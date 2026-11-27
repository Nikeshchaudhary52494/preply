import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDuration } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { startChallenge } from "./actions";

export const metadata: Metadata = { title: "Challenges" };

export default async function ChallengesPage() {
  const supabase = await createClient();
  await supabase.rpc("finalize_expired_tests");
  const [{ data: challenges }, { data: mine }] = await Promise.all([
    supabase
      .from("challenges")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("test_sessions")
      .select("id, challenge_id, status, score, max_score, time_taken_seconds")
      .not("challenge_id", "is", null),
  ]);
  const attempt = new Map((mine ?? []).map((s) => [s.challenge_id, s]));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Challenges</h1>
        <p className="text-muted-foreground text-sm">
          Tests set by the admin. You get one ranked attempt each; ranking is by
          marks, and faster time wins when marks are equal. Free, no credits.
        </p>
      </div>

      {!challenges?.length ? (
        <p className="text-muted-foreground rounded-lg border p-8 text-center text-sm">
          No challenges yet. Check back soon.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {challenges.map((c) => {
            const a = attempt.get(c.id);
            return (
              <Card key={c.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {c.title}
                    {c.target_user_id && (
                      <Badge variant="secondary">For you</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    {c.exam_name} · {c.topic} · {c.difficulty} ·{" "}
                    {c.question_count} questions ·{" "}
                    {formatDuration(c.duration_seconds)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-2">
                  {!a ? (
                    <form action={startChallenge.bind(null, c.id)}>
                      <Button type="submit">Start challenge</Button>
                    </form>
                  ) : a.status === "submitted" ? (
                    <>
                      <span className="text-sm font-semibold tabular-nums">
                        Your marks: {Number(a.score)} / {Number(a.max_score)} in{" "}
                        {formatDuration(a.time_taken_seconds ?? 0)}
                      </span>
                      <Link
                        href={`/results/${a.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        Review
                      </Link>
                    </>
                  ) : (
                    <Link href={`/tests/${a.id}`} className={buttonVariants()}>
                      {a.status === "in_progress" ? "Continue" : "Start"}
                    </Link>
                  )}
                  <Link
                    href={`/challenges/${c.id}`}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Leaderboard →
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
