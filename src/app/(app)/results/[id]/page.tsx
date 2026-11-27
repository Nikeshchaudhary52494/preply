import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { QuestionReview } from "@/components/question-review";
import { RevisionToggle } from "@/components/revision-toggle";
import { createClient } from "@/lib/supabase/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatTile as Stat } from "@/components/stat-tile";
import { formatAccuracy, formatDateTime, formatDuration } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { getTestResult } from "@/lib/tests/result";
import { cn } from "@/lib/utils";
import { retakeTest } from "./actions";

export const metadata: Metadata = { title: "Result" };

const FILTERS = [
  ["all", "All"],
  ["incorrect", "Incorrect"],
  ["unanswered", "Unanswered"],
  ["correct", "Correct"],
] as const;

export default async function ResultPage(props: PageProps<"/results/[id]">) {
  const { id } = await props.params;
  const { show } = await props.searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const [{ session, items }, profile] = await Promise.all([
    getTestResult(id),
    getMyProfile(),
  ]);
  if (!session) notFound();
  if (!items) redirect(`/tests/${id}`);

  const supabase = await createClient();
  const bankIds = items
    .map((i) => i.questionBankId)
    .filter((x): x is string => Boolean(x));
  const { data: queue } = await supabase
    .from("revision_queue")
    .select("question_bank_id, status")
    .in(
      "question_bank_id",
      bankIds.length ? bankIds : ["00000000-0000-0000-0000-000000000000"],
    );
  const queueStatus = new Map(
    (queue ?? []).map((q) => [
      q.question_bank_id,
      q.status as "pending" | "mastered" | "archived",
    ]),
  );

  const filter = FILTERS.find(([k]) => k === show)?.[0] ?? "all";
  const visible =
    filter === "all" ? items : items.filter((i) => i.status === filter);
  const isRevision = session.test_type === "revision";

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-muted-foreground text-sm">
          {isRevision ? "Revision" : session.difficulty} ·{" "}
          {session.submitted_at &&
            formatDateTime(session.submitted_at, profile.timezone)}
        </p>
        <h1 className="text-3xl font-bold tracking-tight">
          {session.exam_name} · {session.topic}
        </h1>
      </div>

      <section
        aria-label="Summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        <Stat
          label="Score"
          value={`${Number(session.score)} / ${Number(session.max_score)}`}
        />
        <Stat
          label="Accuracy"
          value={formatAccuracy(session.accuracy)}
          hint="correct ÷ answered"
        />
        <Stat label="Correct" value={session.correct_count ?? 0} />
        <Stat label="Incorrect" value={session.incorrect_count ?? 0} />
        <Stat label="Unanswered" value={session.unanswered_count ?? 0} />
        <Stat
          label="Time taken"
          value={formatDuration(session.time_taken_seconds ?? 0)}
          hint={`of ${formatDuration(session.duration_seconds)}`}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        <form action={retakeTest.bind(null, session.id, crypto.randomUUID())}>
          <Button type="submit" variant="outline">
            Retake this test
          </Button>
        </form>
        <Link href="/tests/new" className={buttonVariants()}>
          Create another test
        </Link>
        {session.challenge_id && (
          <Link
            href={`/challenges/${session.challenge_id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            View leaderboard
          </Link>
        )}
      </div>

      <nav aria-label="Filter questions" className="flex flex-wrap gap-1">
        {FILTERS.map(([key, label]) => (
          <Link
            key={key}
            href={
              key === "all" ? `/results/${id}` : `/results/${id}?show=${key}`
            }
            aria-current={filter === key ? "page" : undefined}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm",
              filter === key
                ? "bg-lime border-lime-strong font-semibold"
                : "text-muted-foreground hover:bg-muted hover:text-foreground border-transparent",
            )}
          >
            {label} (
            {key === "all"
              ? items.length
              : items.filter((i) => i.status === key).length}
            )
          </Link>
        ))}
      </nav>

      <ol className="space-y-4">
        {visible.map((item) => (
          <li key={item.id}>
            <QuestionReview
              item={item}
              statusLabels={
                isRevision
                  ? { correct: "Corrected", incorrect: "Still wrong" }
                  : undefined
              }
            >
              {item.questionBankId && (
                <RevisionToggle
                  questionId={item.id}
                  initial={queueStatus.get(item.questionBankId) ?? null}
                />
              )}
            </QuestionReview>
          </li>
        ))}
        {!visible.length && (
          <p className="text-muted-foreground text-sm">
            No questions in this filter.
          </p>
        )}
      </ol>
    </div>
  );
}
