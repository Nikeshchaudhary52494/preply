import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

// Google -> Supabase Auth -> here with ?code=... (or ?error=... if the user cancelled).
// The profile row is created by a database trigger on auth.users, not here.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(
        new URL(safeNext(params.get("next")), env.APP_URL),
      );
    }
    console.error(
      "auth callback: code exchange failed",
      error.code ?? error.message,
    );
  }

  const reason =
    params.get("error") === "access_denied" ? "cancelled" : "failed";
  return NextResponse.redirect(new URL(`/login?error=${reason}`, env.APP_URL));
}
