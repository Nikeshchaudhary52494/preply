"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { rpcCode } from "@/lib/rpc-error";
import { createClient } from "@/lib/supabase/server";

// Same questions, new session. idempotencyKey is minted per page render so a double click
// can't create two retakes.
export async function retakeTest(sessionId: string, idempotencyKey: string) {
  await requireUser();
  if (
    !z.uuid().safeParse(sessionId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    redirect("/history");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("retake_test", {
    p_session_id: sessionId,
    p_idempotency_key: idempotencyKey,
  });
  if (error || !data) {
    log.warn("test.retake_failed", { sessionId, code: rpcCode(error) });
    redirect(`/results/${sessionId}`);
  }
  redirect(`/tests/${data}`);
}
