"use server";

import { redirect } from "next/navigation";
import { env } from "@/lib/env";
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
  redirect("/");
}
