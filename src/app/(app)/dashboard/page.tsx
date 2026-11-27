import type { Metadata } from "next";
import Link from "next/link";
import { ActivityHeatmap } from "@/components/activity-heatmap";
import { AccuracyLineChart } from "@/components/charts";
import { CreditBalanceCard } from "@/components/credit-balance-card";
import { RecentTests } from "@/components/recent-tests";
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
import { addDays } from "@/lib/analytics/calendar";
import { getDashboardData } from "@/lib/analytics/data";
import { formatAccuracy } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";

export const metadata: Metadata = { title: "Dashboard" };

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export default async function DashboardPage() {
  const [profile, d] = await Promise.all([getMyProfile(), getDashboardData()]);
  const firstName = profile.display_name?.split(" ")[0];
  const o = d.overview;

  const byDay = new Map(d.series.map((s) => [s.bucket, s]));
  const last14 = Array.from({ length: 14 }, (_, i) =>
    addDays(d.today, i - 13),
  ).map((day) => ({
    label: shortDate(day),
    value:
      byDay.get(day)?.avg_accuracy == null
        ? null
        : Number(byDay.get(day)!.avg_accuracy),
    detail: `${shortDate(day)} · ${byDay.get(day)?.tests ?? 0} tests`,
  }));
  const hasDaily = last14.some((p) => p.value !== null);

  return (
    <div className="space-y-6">
      <section className="bg-lime flex flex-wrap items-end justify-between gap-4 rounded-[2rem] p-6 sm:p-8">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Welcome{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="text-foreground/80 text-sm">
            {d.streaks.current
              ? `You're on a ${d.streaks.current}-day streak. Keep it going.`
              : "Ready for today's practice?"}{" "}
            · {profile.timezone}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/import"
            className={buttonVariants({ variant: "outline" })}
          >
            Import questions
          </Link>
          <Link href="/tests/new" className={buttonVariants()}>
            Create test
          </Link>
        </div>
      </section>

      {!d.recent.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Start your first test</CardTitle>
            <CardDescription>
              Pick an exam, topic and difficulty and we&apos;ll generate a timed
              mock test, or paste your own questions. Your history, accuracy,
              streak and activity heatmap will appear here.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/tests/new" className={buttonVariants()}>
              Create your first test
            </Link>
            <Link
              href="/import"
              className={buttonVariants({ variant: "outline" })}
            >
              Import questions
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <section
        aria-label="Key numbers"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        <StatTile label="Tests completed" value={o?.tests_completed ?? 0} />
        <StatTile
          label="Questions attempted"
          value={o?.questions_presented ?? 0}
          hint={`${o?.questions_answered ?? 0} answered`}
        />
        <StatTile
          label="Overall accuracy"
          value={formatAccuracy(o?.accuracy)}
          hint="correct ÷ answered"
        />
        <StatTile
          label="Current streak"
          value={`${d.streaks.current} day${d.streaks.current === 1 ? "" : "s"}`}
          hint={`Longest: ${d.streaks.longest}`}
        />
        <StatTile label="Tests today" value={o?.tests_today ?? 0} />
        <CreditBalanceCard />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Daily average accuracy</CardTitle>
            <CardDescription>
              Mean accuracy of tests completed each day, last 14 days
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {hasDaily ? (
              <>
                <AccuracyLineChart
                  data={last14}
                  name="Daily average accuracy"
                  connectNulls={false}
                />
                <TableView
                  columns={["Day", "Tests", "Average accuracy"]}
                  rows={last14
                    .filter((p) => p.value !== null)
                    .map((p) => [
                      p.label,
                      p.detail?.split("· ")[1],
                      `${p.value}%`,
                    ])}
                />
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                No completed tests in the last 14 days.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent tests</CardTitle>
          </CardHeader>
          <CardContent>
            {d.recent.length ? (
              <>
                <RecentTests tests={d.recent} timeZone={profile.timezone} />
                <Link
                  href="/history"
                  className="text-muted-foreground mt-2 inline-block text-sm hover:underline"
                >
                  All tests →
                </Link>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">No tests yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity</CardTitle>
          <CardDescription>
            Completed tests per day, in your time zone
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityHeatmap counts={d.counts} today={d.today} />
        </CardContent>
      </Card>
    </div>
  );
}
