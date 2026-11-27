"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { rpcCode } from "@/lib/rpc-error";
import { createClient } from "@/lib/supabase/server";

const optional = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((v) => v || undefined);

// Free: reuses questions the user already has, no generation and no credits.
export async function startRevision(formData: FormData) {
  await requireUser();
  const p = z
    .object({ idempotency_key: z.uuid(), exam: optional, topic: optional })
    .safeParse(Object.fromEntries(formData));
  if (!p.success) redirect("/revision");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_revision", {
    p_idempotency_key: p.data.idempotency_key,
    p_exam: p.data.exam,
    p_topic: p.data.topic,
  });
  if (error || !data) {
    log.warn("revision.start_failed", { code: rpcCode(error) });
    redirect("/revision?empty=1");
  }
  redirect(`/tests/${data}`);
}

export async function setRevisionStatus(
  testSessionQuestionId: string,
  add: boolean,
): Promise<{ ok: boolean }> {
  await requireUser();
  if (!z.uuid().safeParse(testSessionQuestionId).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_revision_status", {
    p_test_session_question_id: testSessionQuestionId,
    p_add: add,
  });
  return { ok: !error };
}
