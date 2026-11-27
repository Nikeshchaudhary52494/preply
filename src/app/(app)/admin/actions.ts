"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { audit, setImpersonation, switchSessionTo } from "@/lib/impersonation";
import { log } from "@/lib/log";
import { withFingerprints } from "@/lib/questions/fingerprint";
import {
  DIFFICULTIES,
  formatFieldError,
  parseQuestionSet,
} from "@/lib/questions/schema";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120),
  exam_name: z.string().trim().min(1, "Enter an exam").max(100),
  topic: z.string().trim().min(1, "Enter a topic").max(100),
  difficulty: z.enum(DIFFICULTIES),
  duration_minutes: z.coerce
    .number()
    .int()
    .min(1, "At least 1 minute")
    .max(360),
  audience: z.enum(["everyone", "user"]),
  user_email: z.string().trim().max(200).optional(),
  questions_json: z.string().min(1, "Paste the questions JSON").max(2_000_000),
});

export type ChallengeFormState = { errors: string[] } | null;

// Publish a challenge for everyone or for one user. Questions get the same validation as imports.
export async function createChallenge(
  _prev: ChallengeFormState,
  formData: FormData,
): Promise<ChallengeFormState> {
  const adminUser = await requireAdmin();
  const p = schema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { errors: p.error.issues.map((i) => i.message) };

  const parsed = parseQuestionSet(p.data.questions_json, "user_imported");
  if (parsed.errors.length)
    return { errors: parsed.errors.map(formatFieldError) };

  const admin = createAdminClient();
  let target: string | null = null;
  if (p.data.audience === "user") {
    const email = p.data.user_email?.toLowerCase();
    if (!email) return { errors: ["Enter the user's email."] };
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();
    if (!profile)
      return {
        errors: [
          `No user with the email ${email}. They need to sign in once first.`,
        ],
      };
    target = profile.id;
  }

  const { data: id, error } = await admin.rpc("create_challenge", {
    p_admin_id: adminUser.id,
    p_title: p.data.title,
    p_exam_name: p.data.exam_name,
    p_topic: p.data.topic,
    p_difficulty: p.data.difficulty,
    p_duration_seconds: p.data.duration_minutes * 60,
    // null = everyone (the generated type marks the uuid param as required).
    p_target_user_id: target as string,
    p_questions: withFingerprints(parsed.questions),
  });
  if (error || !id) {
    log.error("challenge.create_failed", {
      adminId: adminUser.id,
      code: error?.code,
      message: error?.message,
    });
    return { errors: ["Couldn't create the challenge. Please try again."] };
  }
  await audit(adminUser.id, "challenge_create", target, {
    challengeId: id,
    questions: parsed.questions.length,
  });
  log.info("challenge.created", {
    adminId: adminUser.id,
    challengeId: id,
    questions: parsed.questions.length,
    target,
  });
  redirect(`/challenges/${id}`);
}

// "View as": sign in as a non-admin user (real session, their data and permissions) with a
// signed way back. Audited.
export async function viewAsUser(userId: string) {
  const adminUser = await requireAdmin();
  if (!z.uuid().safeParse(userId).success || userId === adminUser.id)
    redirect("/admin");
  const admin = createAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("id, email, role")
    .eq("id", userId)
    .maybeSingle();
  if (!target?.email || target.role === "admin") redirect("/admin");

  if (!(await switchSessionTo(target.email))) {
    log.error("impersonate.failed", {
      adminId: adminUser.id,
      targetId: userId,
    });
    redirect("/admin");
  }
  await setImpersonation(adminUser.id, target.id);
  await audit(adminUser.id, "impersonate_start", target.id);
  log.info("impersonate.start", { adminId: adminUser.id, targetId: target.id });
  redirect("/dashboard");
}
