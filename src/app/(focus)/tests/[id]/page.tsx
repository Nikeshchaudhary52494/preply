import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { TestRunner } from "@/components/test-runner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDuration } from "@/lib/format";
import type { OptionLabel, Options } from "@/lib/questions/schema";
import { createClient } from "@/lib/supabase/server";
import { startTest } from "./actions";

export const metadata: Metadata = { title: "Test" };

// Matches private.save_grace() in the database.
const GRACE_MS = 15_000;
// Request time on the server (kept out of render for the React purity lint).
const serverNow = () => Date.now();

export default async function TestPage(props: PageProps<"/tests/[id]">) {
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: s } = await supabase
    .from("test_sessions")
    .select(
      "id, exam_name, topic, difficulty, question_count, duration_seconds, status, started_at, test_type",
    )
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();
  if (s.status === "submitted") redirect(`/results/${id}`);

  const title = `${s.exam_name} · ${s.topic}`;

  if (s.status === "ready" || !s.started_at) {
    return (
      <Card className="mx-auto mt-8 w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>
            {s.test_type === "revision" ? "Revision" : s.difficulty} ·{" "}
            {s.question_count} questions · {formatDuration(s.duration_seconds)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="text-muted-foreground list-inside list-disc space-y-1 text-sm">
            <li>
              The timer starts when you press Start and keeps running if you
              leave.
            </li>
            <li>Answers save automatically as you go.</li>
            <li>The test submits automatically when time runs out.</li>
            <li>Correct answers and explanations appear after you submit.</li>
          </ul>
        </CardContent>
        <CardFooter className="gap-2">
          <form action={startTest.bind(null, s.id)}>
            <Button type="submit" size="lg">
              Start test
            </Button>
          </form>
          <Link
            href="/dashboard"
            className="text-muted-foreground text-sm hover:underline"
          >
            Not now
          </Link>
        </CardFooter>
      </Card>
    );
  }

  // Server timestamps are the source of truth; the countdown in the browser is display only.
  const deadline = new Date(s.started_at).getTime() + s.duration_seconds * 1000;
  if (serverNow() > deadline + GRACE_MS) {
    await supabase.rpc("submit_test", { p_session_id: id });
    redirect(`/results/${id}`);
  }

  const [{ data: questions }, { data: attempts }] = await Promise.all([
    supabase
      .from("test_session_questions")
      .select("id, position, question_snapshot")
      .eq("test_session_id", id)
      .order("position"),
    supabase
      .from("question_attempts")
      .select("test_session_question_id, selected_option, marked_for_review")
      .eq("test_session_id", id),
  ]);

  const initial = Object.fromEntries(
    (attempts ?? []).map((a) => [
      a.test_session_question_id,
      {
        selected: a.selected_option as OptionLabel | null,
        marked: a.marked_for_review,
      },
    ]),
  );

  return (
    <TestRunner
      sessionId={id}
      title={title}
      deadline={deadline}
      serverNow={serverNow()}
      initial={initial}
      questions={(questions ?? []).map((q) => {
        const snap = q.question_snapshot as {
          question_text: string;
          options: Options;
        };
        return {
          id: q.id,
          position: q.position,
          text: snap.question_text,
          options: snap.options,
        };
      })}
    />
  );
}
