// Pure date math on local calendar dates ("YYYY-MM-DD"). Days are counted in UTC so
// daylight-saving shifts never add or drop a day; the database already did the
// time-zone conversion when it bucketed tests into local dates.
const DAY_MS = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);

export function addDays(date: string, n: number): string {
  return new Date(toMs(date) + n * DAY_MS).toISOString().slice(0, 10);
}

export function weekday(date: string): number {
  return new Date(toMs(date)).getUTCDay(); // 0 = Sunday
}

// Current streak counts back from today, or from yesterday if today has no test yet
// (a streak isn't broken until the day is over). Longest is the best run ever.
export function computeStreaks(activeDays: string[], today: string) {
  const days = new Set(activeDays);
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of [...days].sort()) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let cursor = days.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

// Intensity buckets for the heatmap: 0 | 1 | 2 | 3-4 | 5+.
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

export type HeatCell = {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
} | null;

// GitHub-style grid: `weeks` columns (Sunday-first), ending with the week containing today.
// Future days in the last column are null.
export function buildHeatmap(
  counts: Map<string, number>,
  today: string,
  weeks = 53,
): HeatCell[][] {
  const start = addDays(today, -((weeks - 1) * 7 + weekday(today)));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      if (date > today) return null;
      const count = counts.get(date) ?? 0;
      return { date, count, level: heatLevel(count) };
    }),
  );
}

export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}
