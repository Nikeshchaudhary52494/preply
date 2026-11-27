"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { OPTION_LABELS } from "@/lib/questions/schema";
import { rpcCode, type RpcCode } from "@/lib/rpc-error";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid();

export async function startTest(sessionId: string) {
  await requireUser();
  if (!id.safeParse(sessionId).success) redirect("/dashboard");
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_test", {
    p_session_id: sessionId,
  });
  if (error) log.warn("test.start_failed", { sessionId, code: rpcCode(error) });
  redirect(`/tests/${sessionId}`);
}

const answersSchema = z
  .array(
    z.object({
      id: z.uuid(),
      selected: z.enum(OPTION_LABELS).nullable(),
      marked: z.boolean(),
    }),
  )
  .max(200);

export async function saveAnswers(
  sessionId: string,
  answers: z.input<typeof answersSchema>,
): Promise<{ ok: true } | { error: RpcCode }> {
  await requireUser();
  const parsed = answersSchema.safeParse(answers);
  if (!id.safeParse(sessionId).success || !parsed.success)
    return { error: "invalid_input" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_answers", {
    p_session_id: sessionId,
    p_answers: parsed.data.map((a) => ({
      test_session_question_id: a.id,
      selected_option: a.selected,
      marked_for_review: a.marked,
    })),
  });
  return error ? { error: rpcCode(error) ?? "unknown" } : { ok: true };
}

// Idempotent on the server; safe to call from both the timer and the submit button.
export async function submitTest(
  sessionId: string,
): Promise<{ error: RpcCode } | void> {
  await requireUser();
  if (!id.safeParse(sessionId).success) return { error: "invalid_input" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_test", {
    p_session_id: sessionId,
  });
  if (error) {
    log.warn("test.submit_failed", { sessionId, code: rpcCode(error) });
    return { error: rpcCode(error) ?? "unknown" };
  }
  redirect(`/results/${sessionId}`);
}
