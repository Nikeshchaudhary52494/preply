import type { Metadata } from "next";
import { signInWithGoogle } from "@/app/auth/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { safeNext } from "@/lib/safe-next";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS = new Map([
  ["cancelled", "Google sign-in was cancelled. Try again when you're ready."],
  ["failed", "We couldn't complete sign-in. Please try again."],
  [
    "start_failed",
    "We couldn't reach the sign-in service. Please try again shortly.",
  ],
]);

export default async function LoginPage(props: PageProps<"/login">) {
  const { error, next } = await props.searchParams;
  const message = typeof error === "string" ? ERRORS.get(error) : undefined;
  // Redirected here from a protected page: new visit or an expired session.
  const notice =
    !message && typeof next === "string"
      ? "Please sign in to continue."
      : undefined;

  return (
    <main className="bg-muted flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16">
      <Logo />
      <Card className="w-full max-w-sm rounded-[2rem] p-2 shadow-sm ring-0">
        <CardHeader>
          <CardTitle className="text-2xl font-bold tracking-tight">
            Sign in
          </CardTitle>
          <CardDescription>
            Use your Google account to save tests, track progress and revise
            mistakes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {message && (
            <p
              role="alert"
              className="border-destructive/40 bg-destructive/10 text-destructive rounded-xl border px-3 py-2 text-sm"
            >
              {message}
            </p>
          )}
          {notice && <p className="text-muted-foreground text-sm">{notice}</p>}
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={safeNext(next)} />
            <Button type="submit" size="lg" className="w-full">
              Continue with Google
            </Button>
          </form>
          <div className="text-muted-foreground flex items-center gap-3 text-xs">
            <span className="bg-border h-px flex-1" /> or{" "}
            <span className="bg-border h-px flex-1" />
          </div>
          <PasswordForm next={safeNext(next)} />
        </CardContent>
      </Card>
    </main>
  );
}
