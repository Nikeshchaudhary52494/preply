import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, test } from "vitest";

import { testEnv } from "../local-env";

const url = testEnv.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, testEnv.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});
const created: string[] = [];

async function makeUser(): Promise<{ id: string; client: SupabaseClient }> {
  const email = `int-${crypto.randomUUID()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: "int-password-1",
    email_confirm: true,
  });
  if (error) throw error;
  created.push(data.user.id);
  const client = createClient(
    url,
    testEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false },
    },
  );
  await client.auth.signInWithPassword({ email, password: "int-password-1" });
  return { id: data.user.id, client };
}

const balance = async (id: string) =>
  (
    await admin
      .from("credit_balances")
      .select("balance")
      .eq("user_id", id)
      .single()
  ).data!.balance;
const ledger = async (id: string) =>
  (
    (await admin.from("credit_transactions").select("amount").eq("user_id", id))
      .data ?? []
  ).reduce((n, r) => n + r.amount, 0);

afterAll(async () => {
  for (const id of created) await admin.auth.admin.deleteUser(id);
});

describe("concurrent credit reservations", () => {
  test("parallel jobs never overdraw the balance", async () => {
    const { id } = await makeUser();
    await admin.rpc("admin_adjust_credits", {
      p_user_id: id,
      p_amount: -70,
      p_reason: "test setup",
      p_idempotency_key: "setup",
    });
    expect(await balance(id)).toBe(30);

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        admin.rpc("start_generation_job", {
          p_user_id: id,
          p_idempotency_key: `k${i}`,
          p_input: {},
          p_requested_count: 10,
          p_provider: "openai",
          p_model: "m",
        }),
      ),
    );
    const ok = results.filter((r) => !r.error).length;
    const insufficient = results.filter(
      (r) => r.error?.message === "insufficient_credits",
    ).length;
    expect(ok).toBe(3);
    expect(insufficient).toBe(7);
    expect(await balance(id)).toBe(0);
    expect(await ledger(id)).toBe(0);
  });

  test("the same idempotency key in parallel charges once", async () => {
    const { id } = await makeUser();
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        admin.rpc("start_generation_job", {
          p_user_id: id,
          p_idempotency_key: "same",
          p_input: {},
          p_requested_count: 10,
          p_provider: "openai",
          p_model: "m",
        }),
      ),
    );
    expect(results.every((r) => !r.error)).toBe(true);
    expect(
      new Set(results.map((r) => (r.data as { job_id: string }[])[0].job_id))
        .size,
    ).toBe(1);
    expect(await balance(id)).toBe(90);
    const { count } = await admin
      .from("credit_transactions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", id)
      .eq("event_type", "reserve");
    expect(count).toBe(1);
  });
});

describe("concurrent answer saves and submissions", () => {
  test("racing saves and submits produce one consistent result", async () => {
    const { id, client } = await makeUser();
    const questions = Array.from({ length: 10 }, (_, i) => ({
      question_text: `C${i}`,
      options: { A: "a", B: "b", C: "c", D: "d" },
      correct_option: "A",
      explanation: "e",
      source_type: "user_imported",
      normalized_fingerprint: `c${i}-${id}`,
    }));
    const { data: sessionId } = await admin.rpc("create_test_session", {
      p_user_id: id,
      p_idempotency_key: "race",
      p_test_type: "imported",
      p_exam_name: "X",
      p_topic: "Y",
      p_difficulty: "Hard",
      p_duration_seconds: 600,
      p_questions: questions,
    });
    await client.rpc("start_test", { p_session_id: sessionId });
    const { data: qs } = await client
      .from("test_session_questions")
      .select("id")
      .eq("test_session_id", sessionId);

    const saves = qs!.map((q, i) =>
      client.rpc("save_answers", {
        p_session_id: sessionId,
        p_answers: [
          {
            test_session_question_id: q.id,
            selected_option: i % 2 ? "A" : "B",
            marked_for_review: false,
          },
        ],
      }),
    );
    const submits = Array.from({ length: 5 }, () =>
      client.rpc("submit_test", { p_session_id: sessionId }),
    );
    const settled = await Promise.all([...saves, ...submits]);
    // Saves either landed before scoring or were rejected after it; never anything else.
    for (const r of settled)
      if (r.error) expect(r.error.message).toBe("already_submitted");

    const { data: s } = await client
      .from("test_sessions")
      .select("*")
      .eq("id", sessionId)
      .single();
    const { data: attempts } = await client
      .from("question_attempts")
      .select("selected_option, is_correct")
      .eq("test_session_id", sessionId);
    expect(s.status).toBe("submitted");
    expect(attempts).toHaveLength(10);
    for (const a of attempts!) {
      expect(a.is_correct).toBe(
        a.selected_option === null ? null : a.selected_option === "A",
      );
    }
    expect(s.correct_count).toBe(attempts!.filter((a) => a.is_correct).length);
    expect(s.correct_count + s.incorrect_count + s.unanswered_count).toBe(10);
  });
});

describe("analytics with a large history", () => {
  test("aggregates stay fast with thousands of tests", async () => {
    const { id, client } = await makeUser();
    const now = Date.now();
    const rows = Array.from({ length: 3000 }, (_, i) => {
      const at = new Date(
        now - (i % 700) * 86_400_000 - (i % 5) * 3_600_000,
      ).toISOString();
      const correct = i % 11;
      return {
        user_id: id,
        exam_name: "SSC CGL",
        topic: ["English", "Polity", "History"][i % 3],
        difficulty: "Hard",
        question_count: 10,
        duration_seconds: 600,
        status: "submitted",
        test_type: "imported",
        started_at: at,
        submitted_at: at,
        correct_count: correct,
        incorrect_count: 10 - correct,
        unanswered_count: 0,
        accuracy: correct * 10,
        score: correct,
        max_score: 10,
      };
    });
    for (let i = 0; i < rows.length; i += 1000) {
      const { error } = await admin
        .from("test_sessions")
        .insert(rows.slice(i, i + 1000));
      if (error) throw error;
    }

    const timings: Record<string, number> = {};
    const time = async (
      name: string,
      fn: () => PromiseLike<{ error: unknown }>,
    ) => {
      const t = performance.now();
      const { error } = await fn();
      timings[name] = Math.round(performance.now() - t);
      expect(error).toBeNull();
    };
    await time("overview", () => client.rpc("analytics_overview"));
    await time("series_365_day", () =>
      client.rpc("analytics_series", { p_days: 365, p_bucket: "day" }),
    );
    await time("series_365_week", () =>
      client.rpc("analytics_series", { p_days: 365, p_bucket: "week" }),
    );
    await time("topics_365", () =>
      client.rpc("analytics_topics", { p_days: 365 }),
    );
    await time("tests_365", () =>
      client.rpc("analytics_tests", { p_days: 365 }),
    );
    await time("activity_days", () => client.rpc("activity_days"));
    await time("history_page", () =>
      client.rpc("test_history", { p_limit: 25 }),
    );
    console.log("analytics timings (ms, 3000 tests):", timings);
    for (const ms of Object.values(timings)) expect(ms).toBeLessThan(1000);

    const { data: o } = await client.rpc("analytics_overview").single();
    expect((o as { tests_completed: number }).tests_completed).toBe(3000);
  });
});
