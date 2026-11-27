import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isAdmin } from "@/lib/auth";
import { formatDuration } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { startChallenge } from "../actions";

export const metadata: Metadata = { title: "Challenge leaderboard" };

export default async function ChallengeLeaderboardPage(
  props: PageProps<"/challenges/[id]">,
) {
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const admin = await isAdmin();
  // Admins can open individual challenges too; RLS only shows a user their own.
  const challengeQuery = (admin ? createAdminClient() : supabase)
    .from("challenges")
    .select("*")
    .eq("id", id);
  const [{ data: c }, { data: rows }, { data: mine }] = await Promise.all([
    challengeQuery.maybeSingle(),
    supabase.rpc("challenge_leaderboard", { p_challenge_id: id }),
    supabase
      .from("test_sessions")
      .select("id, status")
      .eq("challenge_id", id)
      .maybeSingle(),
  ]);
  if (!c) notFound();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/challenges"
          className="text-muted-foreground text-sm hover:underline"
        >
          ← Challenges
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{c.title}</h1>
        <p className="text-muted-foreground text-sm">
          {c.exam_name} · {c.topic} · {c.difficulty} · {c.question_count}{" "}
          questions · {formatDuration(c.duration_seconds)}
        </p>
      </div>
      {!mine && !admin && (
        <form action={startChallenge.bind(null, c.id)}>
          <Button type="submit">Start challenge</Button>
        </form>
      )}
      {mine && mine.status !== "submitted" && (
        <Link href={`/tests/${mine.id}`} className={buttonVariants()}>
          Continue your attempt
        </Link>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Leaderboard</CardTitle>
          <CardDescription>
            First attempts only. Ranked by marks, then faster time.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <LeaderboardTable
            empty="No one has finished this challenge yet."
            rows={(rows ?? []).map((r) => ({
              rank: Number(r.rank),
              name: r.name,
              score: Number(r.score),
              maxScore: Number(r.max_score),
              seconds: r.time_taken_seconds,
              isMe: r.is_me,
            }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
