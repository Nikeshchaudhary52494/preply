import type { Metadata } from "next";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { formatAccuracy, formatDateTime } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { selectClass } from "@/lib/utils";
import { startRevision } from "./actions";

export const metadata: Metadata = { title: "Weekly revision" };

const one = (v: string | string[] | undefined) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 100) : undefined;

export default async function RevisionPage(props: PageProps<"/revision">) {
  const sp = await props.searchParams;
  const exam = one(sp.exam);
  const topic = one(sp.topic);

  const supabase = await createClient();
  await supabase.rpc("finalize_expired_tests");
  const [profile, all, filtered, past] = await Promise.all([
    getMyProfile(),
    supabase.rpc("revision_eligible"),
    supabase.rpc("revision_eligible", { p_exam: exam, p_topic: topic }),
    supabase.rpc("test_history", { p_type: "revision", p_limit: 10 }),
  ]);
  const everything = all.data ?? [];
  const eligible = filtered.data ?? [];
  const exams = [...new Set(everything.map((e) => e.exam_name))].sort();
  const topics = [...new Set(everything.map((e) => e.topic))].sort();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Weekly revision</h1>
        <p className="text-muted-foreground text-sm">
          Questions you answered incorrectly in the last 7 days (
          {profile.timezone}). A question stays here until you answer it
          correctly in a revision test. Your original attempts are never
          changed, and revision is free.
        </p>
      </div>

      {!everything.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Nothing to revise this week</CardTitle>
            <CardDescription>
              {sp.empty
                ? "There are no eligible questions for that selection. "
                : ""}
              You have no wrong answers from the last 7 days. Take a new test to
              find topics to work on.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/tests/new" className={buttonVariants()}>
              Create a test
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              {eligible.length} question{eligible.length === 1 ? "" : "s"} to
              revise
            </CardTitle>
            <CardDescription>
              About 1 minute per question. Duplicates are never repeated within
              a session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="grid gap-3 sm:grid-cols-3 sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="exam">Exam</Label>
                <select
                  id="exam"
                  name="exam"
                  defaultValue={exam ?? ""}
                  className={selectClass}
                >
                  <option value="">All exams</option>
                  {exams.map((e) => (
                    <option key={e}>{e}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="topic">Topic</Label>
                <select
                  id="topic"
                  name="topic"
                  defaultValue={topic ?? ""}
                  className={selectClass}
                >
                  <option value="">All topics</option>
                  {topics.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <Button type="submit" variant="outline">
                Filter
              </Button>
            </form>

            <form action={startRevision}>
              <input
                type="hidden"
                name="idempotency_key"
                value={crypto.randomUUID()}
              />
              {exam && <input type="hidden" name="exam" value={exam} />}
              {topic && <input type="hidden" name="topic" value={topic} />}
              <Button type="submit" size="lg" disabled={!eligible.length}>
                Start revision ({Math.min(eligible.length, 50)} questions)
              </Button>
            </form>

            <ul className="divide-y text-sm">
              {eligible.slice(0, 20).map((e) => (
                <li key={e.queue_id} className="py-2">
                  <p className="line-clamp-2">{e.question_text}</p>
                  <p className="text-muted-foreground text-xs">
                    {e.exam_name} · {e.topic} · last wrong{" "}
                    {formatDateTime(e.last_attempt_at, profile.timezone)}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Previous revision tests</CardTitle>
        </CardHeader>
        <CardContent>
          {past.data?.length ? (
            <ul className="divide-y text-sm">
              {past.data.map((r) => (
                <li key={r.id}>
                  <Link
                    href={
                      r.status === "submitted"
                        ? `/results/${r.id}`
                        : `/tests/${r.id}`
                    }
                    className="hover:bg-muted/50 -mx-2 flex justify-between gap-3 rounded-md px-2 py-2"
                  >
                    <span>
                      {formatDateTime(
                        r.submitted_at ?? r.created_at,
                        profile.timezone,
                      )}{" "}
                      · {r.question_count} questions
                    </span>
                    <span className="tabular-nums">
                      {r.status === "submitted"
                        ? `${formatAccuracy(r.accuracy)} corrected`
                        : "Not finished"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">
              No revision tests yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
