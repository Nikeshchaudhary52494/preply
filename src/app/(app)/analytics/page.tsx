import type { Metadata } from "next";
import Link from "next/link";
import {
  AccuracyLineChart,
  CorrectIncorrectChart,
  TopicAccuracyChart,
} from "@/components/charts";
import { StatTile } from "@/components/stat-tile";
import { TableView } from "@/components/table-view";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { addDays } from "@/lib/analytics/calendar";
import { getAnalytics } from "@/lib/analytics/data";
import { formatAccuracy, formatDateTime } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

const RANGES = [7, 30, 90, 365] as const;
const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export default async function AnalyticsPage(props: PageProps<"/analytics">) {
  const { range } = await props.searchParams;
  const days = RANGES.find((r) => String(r) === range) ?? 30;
  const [profile, a] = await Promise.all([getMyProfile(), getAnalytics(days)]);

  const tests = a.daily.reduce((n, d) => n + d.tests, 0);
  const correct = a.daily.reduce((n, d) => n + d.correct, 0);
  const incorrect = a.daily.reduce((n, d) => n + d.incorrect, 0);
  const accuracy =
    correct + incorrect
      ? Math.round((correct * 10000) / (correct + incorrect)) / 100
      : null;
  const since = addDays(a.today, -(days - 1));

  const perTest = a.tests.map((t, i) => ({
    label: `#${i + 1}`,
    value: t.accuracy == null ? null : Number(t.accuracy),
    detail: `${formatDateTime(t.submitted_at, profile.timezone)} · ${t.topic} · score ${Number(t.score)}/${Number(t.max_score)}`,
  }));
  const daily = a.daily.map((d) => ({
    label: shortDate(d.bucket),
    value: d.avg_accuracy == null ? null : Number(d.avg_accuracy),
    detail: `${shortDate(d.bucket)} · ${d.tests} test${d.tests === 1 ? "" : "s"}`,
  }));
  const topics = a.topics
    .filter((t) => t.accuracy != null)
    .map((t) => ({
      topic: t.topic,
      accuracy: Math.round(Number(t.accuracy)),
      tests: t.tests,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
          <p className="text-muted-foreground text-sm">
            {shortDate(since)} – {shortDate(a.today)} · {profile.timezone}
          </p>
        </div>
        <nav aria-label="Date range" className="flex gap-1">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/analytics?range=${r}`}
              aria-current={r === days ? "page" : undefined}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm",
                r === days
                  ? "bg-lime ring-lime-strong font-semibold ring-1"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {r === 365 ? "1 year" : `${r} days`}
            </Link>
          ))}
        </nav>
      </div>

      {!tests ? (
        <div className="rounded-lg border p-8 text-center">
          <p className="font-medium">No completed tests in this range.</p>
          <p className="text-muted-foreground text-sm">
            Charts appear once you submit a test.
          </p>
          <Link href="/tests/new" className={`${buttonVariants()} mt-3`}>
            Create a test
          </Link>
        </div>
      ) : (
        <>
          <section
            aria-label="Range summary"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <StatTile label="Tests completed" value={tests} />
            <StatTile label="Questions answered" value={correct + incorrect} />
            <StatTile
              label="Accuracy"
              value={formatAccuracy(accuracy)}
              hint="correct ÷ answered"
            />
            <StatTile
              label="Correct / incorrect"
              value={`${correct} / ${incorrect}`}
            />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Accuracy per test</CardTitle>
                <CardDescription>
                  Each completed test in order (latest 200)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <AccuracyLineChart data={perTest} name="Accuracy" />
                <TableView
                  columns={["#", "Completed", "Accuracy"]}
                  rows={perTest.map((p) => [
                    p.label,
                    p.detail,
                    p.value == null ? "N/A" : `${p.value}%`,
                  ])}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Daily average accuracy</CardTitle>
                <CardDescription>
                  Mean of per-test accuracy for tests completed each day
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <AccuracyLineChart data={daily} name="Daily average accuracy" />
                <TableView
                  columns={["Day", "Tests", "Average accuracy"]}
                  rows={a.daily.map((d) => [
                    shortDate(d.bucket),
                    d.tests,
                    formatAccuracy(d.avg_accuracy),
                  ])}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Correct vs incorrect</CardTitle>
                <CardDescription>Answered questions per day</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <CorrectIncorrectChart
                  data={a.daily.map((d) => ({
                    label: shortDate(d.bucket),
                    correct: d.correct,
                    incorrect: d.incorrect,
                  }))}
                />
                <TableView
                  columns={["Day", "Correct", "Incorrect", "Unanswered"]}
                  rows={a.daily.map((d) => [
                    shortDate(d.bucket),
                    d.correct,
                    d.incorrect,
                    d.unanswered,
                  ])}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Topic performance</CardTitle>
                <CardDescription>
                  Accuracy by topic (correct ÷ answered)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {topics.length ? (
                  <>
                    <TopicAccuracyChart data={topics} />
                    <TableView
                      columns={[
                        "Topic",
                        "Tests",
                        "Correct",
                        "Incorrect",
                        "Accuracy",
                      ]}
                      rows={a.topics.map((t) => [
                        t.topic,
                        t.tests,
                        t.correct,
                        t.incorrect,
                        formatAccuracy(t.accuracy),
                      ])}
                    />
                  </>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    No answered questions yet.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Weekly summary</CardTitle>
              <CardDescription>Weeks start on Monday</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Week of</TableHead>
                    <TableHead className="text-right">Tests</TableHead>
                    <TableHead className="text-right">Answered</TableHead>
                    <TableHead className="text-right">Correct</TableHead>
                    <TableHead className="text-right">Incorrect</TableHead>
                    <TableHead className="text-right">Avg accuracy</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...a.weekly].reverse().map((w) => (
                    <TableRow key={w.bucket}>
                      <TableCell>{shortDate(w.bucket)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {w.tests}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {w.correct + w.incorrect}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {w.correct}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {w.incorrect}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatAccuracy(w.avg_accuracy)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
