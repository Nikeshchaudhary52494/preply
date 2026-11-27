import "server-only";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import {
  signImpersonation,
  verifyImpersonation,
} from "@/lib/impersonation-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const COOKIE = "preply_view_as";
const TTL_MS = 2 * 60 * 60 * 1000;

// Replace the browser's session with a real session for `email` (server-generated magic link,
// verified immediately; nothing is emailed). Everything then runs as that user under RLS.
export async function switchSessionTo(email: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error || !data.properties?.hashed_token) return false;
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: data.properties.hashed_token,
  });
  return !verifyError;
}

export async function setImpersonation(adminId: string, targetId: string) {
  (await cookies()).set(
    COOKIE,
    signImpersonation(
      { adminId, targetId, expiresAt: Date.now() + TTL_MS },
      env.SUPABASE_SECRET_KEY,
    ),
    {
      httpOnly: true,
      secure: env.APP_URL.startsWith("https://"),
      sameSite: "lax",
      path: "/",
      maxAge: TTL_MS / 1000,
    },
  );
}

export async function clearImpersonation() {
  (await cookies()).delete(COOKIE);
}

// Valid only while the signed-in user is the impersonated target.
export async function getImpersonation(currentUserId: string | undefined) {
  const claims = verifyImpersonation(
    (await cookies()).get(COOKIE)?.value,
    env.SUPABASE_SECRET_KEY,
  );
  return claims && claims.targetId === currentUserId ? claims : null;
}

export async function audit(
  adminId: string,
  action: "impersonate_start" | "impersonate_stop" | "challenge_create",
  targetUserId?: string | null,
  details?: Record<string, unknown>,
) {
  await createAdminClient()
    .from("admin_audit_log")
    .insert({
      admin_id: adminId,
      action,
      target_user_id: targetUserId ?? null,
      details: (details ?? null) as never,
    });
}
