import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ChallengeForm } from "./challenge-form";

export const metadata: Metadata = { title: "New challenge" };

export default async function NewChallengePage() {
  await requireAdmin();
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <Link
          href="/admin"
          className="text-muted-foreground text-sm hover:underline"
        >
          ← Admin
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">New challenge</h1>
        <p className="text-muted-foreground text-sm">
          Publish a fixed set of questions for everyone (ranked on the
          leaderboards) or for one user.
        </p>
      </div>
      <ChallengeForm />
    </div>
  );
}
