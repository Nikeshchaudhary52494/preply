"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { rpcCode } from "@/lib/rpc-error";
import { createClient } from "@/lib/supabase/server";

// Start (or resume) the caller's single ranked attempt. Free: no credits.
export async function startChallenge(challengeId: string) {
  await requireUser();
  if (!z.uuid().safeParse(challengeId).success) redirect("/challenges");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_challenge", {
    p_challenge_id: challengeId,
  });
  if (error || !data) {
    log.warn("challenge.start_failed", { challengeId, code: rpcCode(error) });
    redirect("/challenges");
  }
  redirect(`/tests/${data}`);
}
