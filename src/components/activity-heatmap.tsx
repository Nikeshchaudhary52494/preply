import { buildHeatmap } from "@/lib/analytics/calendar";

const CELL = 11;
const GAP = 3;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function cellLabel(date: string, count: number) {
  const d = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${count === 0 ? "No" : count} test${count === 1 ? "" : "s"} on ${d}`;
}

// A label at each column where a new month begins (skipping the partial first column).
function monthStarts(grid: ReturnType<typeof buildHeatmap>) {
  const labels: { x: number; label: string }[] = [];
  let prev = -1;
  grid.forEach((week, i) => {
    const first = week.find(Boolean);
    const m = first ? Number(first.date.slice(5, 7)) - 1 : -1;
    if (i > 0 && m !== prev && m >= 0)
      labels.push({ x: i * (CELL + GAP), label: MONTHS[m] });
    prev = m;
  });
  return labels;
}

// GitHub-style heatmap of completed tests per local day (server-rendered SVG; each cell
// carries a <title> for hover and an accessible name).
export function ActivityHeatmap({
  counts,
  today,
}: {
  counts: Map<string, number>;
  today: string;
}) {
  const grid = buildHeatmap(counts, today);
  const width = grid.length * (CELL + GAP);
  const height = 7 * (CELL + GAP) + 16;
  const total = [...counts.entries()]
    .filter(([d]) => d >= (grid[0].find(Boolean)?.date ?? ""))
    .reduce((n, [, c]) => n + c, 0);

  const monthLabels = monthStarts(grid);

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-sm">
        {total} test{total === 1 ? "" : "s"} completed in the last year
      </p>
      <div
        className="overflow-x-auto pb-1"
        tabIndex={0}
        role="region"
        aria-label="Activity heatmap (scrollable)"
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label="Completed tests per day over the last year"
          className="block h-auto w-full min-w-[640px]"
        >
          {monthLabels.map((m) => (
            <text
              key={m.x}
              x={m.x}
              y={10}
              fontSize={10}
              fill="var(--viz-ink-2)"
            >
              {m.label}
            </text>
          ))}
          {grid.map((week, w) =>
            week.map(
              (cell, d) =>
                cell && (
                  <rect
                    key={cell.date}
                    x={w * (CELL + GAP)}
                    y={16 + d * (CELL + GAP)}
                    width={CELL}
                    height={CELL}
                    rx={2}
                    fill={`var(--heat-${cell.level})`}
                    aria-label={cellLabel(cell.date, cell.count)}
                  >
                    <title>{cellLabel(cell.date, cell.count)}</title>
                  </rect>
                ),
            ),
          )}
        </svg>
      </div>
      <div
        className="text-muted-foreground flex items-center gap-1 text-xs"
        aria-hidden
      >
        Less
        {[0, 1, 2, 3, 4].map((l) => (
          <span
            key={l}
            className="inline-block size-[11px] rounded-[2px]"
            style={{ background: `var(--heat-${l})` }}
          />
        ))}
        More <span className="ml-2">(0 · 1 · 2 · 3–4 · 5+ tests)</span>
      </div>
    </div>
  );
}
