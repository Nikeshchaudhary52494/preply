import type { Metadata } from "next";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/server";
import { NativeSelect } from "@/components/ui/native-select";

export const metadata: Metadata = { title: "Leaderboard" };

const one = (v: string | string[] | undefined) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 100) : undefined;

// Combined ranking across all public challenges for an exam (optionally one topic).
export default async function LeaderboardPage(
  props: PageProps<"/leaderboard">,
) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { data: challenges } = await supabase
    .from("challenges")
    .select("exam_name, topic")
    .is("target_user_id", null);
  const exams = [...new Set((challenges ?? []).map((c) => c.exam_name))].sort();
  const exam = one(sp.exam) ?? exams[0];
  const topics = [
    ...new Set(
      (challenges ?? [])
        .filter((c) => c.exam_name === exam)
        .map((c) => c.topic),
    ),
  ].sort();
  const topic = one(sp.topic);

  const { data: rows } = exam
    ? await supabase.rpc("exam_topic_leaderboard", {
        p_exam: exam,
        p_topic: topic,
      })
    : { data: [] };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Leaderboard</h1>
        <p className="text-muted-foreground text-sm">
          Everyone&apos;s first attempts at public challenges, added up per exam
          and topic. More marks rank higher; with equal marks, less total time
          wins.
        </p>
      </div>

      {!exams.length ? (
        <p className="text-muted-foreground rounded-lg border p-8 text-center text-sm">
          No challenges yet.
        </p>
      ) : (
        <>
          <form className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="exam">Exam</Label>
              <NativeSelect id="exam" name="exam" defaultValue={exam}>
                {exams.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="topic">Topic</Label>
              <NativeSelect id="topic" name="topic" defaultValue={topic ?? ""}>
                <option value="">All topics</option>
                {topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </NativeSelect>
            </div>
            <Button type="submit" variant="outline">
              Show
            </Button>
          </form>
          <Card>
            <CardHeader>
              <CardTitle>
                {exam}
                {topic ? ` · ${topic}` : " · all topics"}
              </CardTitle>
              <CardDescription>
                Totals across challenges in this exam{topic ? " and topic" : ""}
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <LeaderboardTable
                empty="No finished attempts yet."
                rows={(rows ?? []).map((r) => ({
                  rank: Number(r.rank),
                  name: r.name,
                  score: Number(r.total_score),
                  maxScore: Number(r.total_max),
                  seconds: r.total_time_seconds,
                  isMe: r.is_me,
                  extra: `${r.challenges} challenge${r.challenges === 1 ? "" : "s"}`,
                }))}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
