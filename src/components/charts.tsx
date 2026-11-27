"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Shared chart anatomy: hairline recessive grid, secondary-ink ticks, 2px lines,
// >=8px dots with a surface ring, bars <=24px with 4px rounded data ends.
const tick = { fill: "var(--viz-ink-2)", fontSize: 12 };
const axis = { stroke: "var(--viz-axis)" };
const tooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--popover-foreground)", fontWeight: 500 },
};
const pct = (v: number) => `${v}%`;

export type LinePoint = {
  label: string;
  value: number | null;
  detail?: string;
};

export function AccuracyLineChart({
  data,
  name,
  connectNulls = true,
}: {
  data: LinePoint[];
  name: string;
  connectNulls?: boolean;
}) {
  return (
    <ChartFrame>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          data={data}
          margin={{ top: 8, right: 12, bottom: 0, left: -12 }}
        >
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis
            dataKey="label"
            tick={tick}
            axisLine={axis}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={pct}
            tick={tick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            {...tooltipStyle}
            formatter={(v) => [v == null ? "N/A" : `${v}%`, name]}
            labelFormatter={(label, payload) =>
              payload?.[0]?.payload?.detail ?? label
            }
          />
          <Line
            type="linear"
            dataKey="value"
            name={name}
            stroke="var(--viz-1)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={{
              r: 4,
              fill: "var(--viz-1)",
              stroke: "var(--viz-surface)",
              strokeWidth: 2,
            }}
            activeDot={{
              r: 6,
              fill: "var(--viz-1)",
              stroke: "var(--viz-surface)",
              strokeWidth: 2,
            }}
            connectNulls={connectNulls}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function CorrectIncorrectChart({
  data,
}: {
  data: { label: string; correct: number; incorrect: number }[];
}) {
  return (
    <ChartFrame>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart
          data={data}
          margin={{ top: 8, right: 12, bottom: 0, left: -12 }}
          barCategoryGap="20%"
        >
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis
            dataKey="label"
            tick={tick}
            axisLine={axis}
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            allowDecimals={false}
            tick={tick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }}
          />
          <Legend
            iconType="circle"
            wrapperStyle={{ fontSize: 12 }}
            formatter={(value) => (
              <span style={{ color: "var(--viz-ink-2)" }}>{value}</span>
            )}
          />
          {/* 2px surface stroke = the gap between stacked segments */}
          <Bar
            dataKey="correct"
            name="Correct"
            stackId="a"
            fill="var(--viz-1)"
            stroke="var(--viz-surface)"
            strokeWidth={2}
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Bar
            dataKey="incorrect"
            name="Incorrect"
            stackId="a"
            fill="var(--viz-2)"
            stroke="var(--viz-surface)"
            strokeWidth={2}
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function TopicAccuracyChart({
  data,
}: {
  data: { topic: string; accuracy: number; tests: number }[];
}) {
  return (
    <ChartFrame>
      <ResponsiveContainer
        width="100%"
        height={Math.max(120, data.length * 36 + 40)}
      >
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 40, bottom: 0, left: 8 }}
        >
          <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={pct}
            tick={tick}
            axisLine={axis}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="topic"
            width={120}
            tick={tick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }}
            formatter={(v, _n, item) => [
              `${v}% (${item.payload.tests} tests)`,
              "Accuracy",
            ]}
          />
          <Bar
            dataKey="accuracy"
            fill="var(--viz-1)"
            maxBarSize={20}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
            label={{
              position: "right",
              fill: "var(--foreground)",
              fontSize: 12,
              formatter: (v: unknown) => `${v}%`,
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

function ChartFrame({ children }: { children: React.ReactNode }) {
  return <div className="w-full min-w-0">{children}</div>;
}
