import { computeStreaks } from "@/lib/analytics/calendar";
import { createClient } from "@/lib/supabase/server";

// Submit tests whose timer ran out while the user was away, so stats are current.
async function finalizeExpired(
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  await supabase.rpc("finalize_expired_tests");
}

export async function getDashboardData() {
  const supabase = await createClient();
  await finalizeExpired(supabase);
  const [overview, days, today, series, recent] = await Promise.all([
    supabase.rpc("analytics_overview").single(),
    supabase.rpc("activity_days"),
    supabase.rpc("local_today"),
    supabase.rpc("analytics_series", { p_days: 14, p_bucket: "day" }),
    supabase
      .from("test_sessions")
      .select(
        "id, exam_name, topic, difficulty, status, test_type, question_count, accuracy, score, max_score, created_at, submitted_at",
      )
      .order("created_at", { ascending: false })
      .limit(6),
  ]);
  const activity = days.data ?? [];
  const todayStr = today.data ?? new Date().toISOString().slice(0, 10);
  return {
    overview: overview.data,
    today: todayStr,
    counts: new Map(activity.map((d) => [d.day, d.tests])),
    streaks: computeStreaks(
      activity.map((d) => d.day),
      todayStr,
    ),
    series: series.data ?? [],
    recent: recent.data ?? [],
  };
}

export async function getAnalytics(days: number) {
  const supabase = await createClient();
  await finalizeExpired(supabase);
  const [daily, weekly, topics, tests, today] = await Promise.all([
    supabase.rpc("analytics_series", { p_days: days, p_bucket: "day" }),
    supabase.rpc("analytics_series", { p_days: days, p_bucket: "week" }),
    supabase.rpc("analytics_topics", { p_days: days }),
    supabase.rpc("analytics_tests", { p_days: days }),
    supabase.rpc("local_today"),
  ]);
  return {
    daily: daily.data ?? [],
    weekly: weekly.data ?? [],
    topics: topics.data ?? [],
    tests: tests.data ?? [],
    today: today.data ?? new Date().toISOString().slice(0, 10),
  };
}
