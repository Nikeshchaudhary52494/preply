"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/env";
import {
  audit,
  clearImpersonation,
  getImpersonation,
  switchSessionTo,
} from "@/lib/impersonation";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const callback = new URL("/auth/callback", env.APP_URL);
  callback.searchParams.set("next", safeNext(formData.get("next")));

  // PKCE: the code verifier is stored in a cookie here and checked in /auth/callback.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) redirect("/login?error=start_failed");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  // "local" ends this browser's session only, not the user's other devices.
  await supabase.auth.signOut({ scope: "local" });
  await clearImpersonation();
  redirect("/");
}

// End "view as": restore the admin's own session if the signed token is valid and they are
// still an admin; otherwise just sign out.
export async function stopViewingAs() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const claims = await getImpersonation(data.user?.id);
  await clearImpersonation();
  if (claims) {
    const { data: adminProfile } = await createAdminClient()
      .from("profiles")
      .select("email, role")
      .eq("id", claims.adminId)
      .maybeSingle();
    if (
      adminProfile?.role === "admin" &&
      adminProfile.email &&
      (await switchSessionTo(adminProfile.email))
    ) {
      await audit(claims.adminId, "impersonate_stop", claims.targetId);
      log.info("impersonate.stop", {
        adminId: claims.adminId,
        targetId: claims.targetId,
      });
      redirect("/admin");
    }
  }
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

export type PasswordState = { error?: string } | null;

// Email + password sign-in for accounts created by an operator (e.g. admins). There is no
// public sign-up form; Supabase Auth applies its own rate limits.
export async function signInWithPassword(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(1).max(200) })
    .safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });
  if (!parsed.success) return { error: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Wrong email or password." };
  redirect(safeNext(formData.get("next")));
}
