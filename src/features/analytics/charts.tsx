"use client";
import {
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export function StatusDonut({
  data,
  total,
}: {
  data: { name: string; value: number; fill: string }[];
  total: number;
}) {
  return (
    <div
      className="relative grid size-40 shrink-0 place-items-center"
      inert
      aria-hidden="true"
    >
      {total > 0 ? (
        <PieChart width={160} height={160} accessibilityLayer={false}>
          <Pie
            data={data.filter((d) => d.value > 0)}
            dataKey="value"
            nameKey="name"
            innerRadius={54}
            outerRadius={73}
            startAngle={90}
            endAngle={-270}
            stroke="var(--card)"
            strokeWidth={2}
            isAnimationActive={false}
          />
        </PieChart>
      ) : (
        <div className="size-36 rounded-full border-[18px] border-muted" />
      )}
      <div className="pointer-events-none absolute text-center">
        <p className="text-3xl font-semibold tabular-nums">{total}</p>
        <p className="text-xs text-muted-foreground">tasks</p>
      </div>
    </div>
  );
}
export function CompletionChart({
  days,
}: {
  days: { date: string; count: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={160} minWidth={0}>
      <LineChart
        data={days}
        margin={{ top: 10, right: 16, bottom: 0, left: 0 }}
      >
        <XAxis
          dataKey="date"
          tickFormatter={(v) => String(v).slice(5)}
          minTickGap={28}
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          tickLine={false}
        />
        <YAxis
          width={28}
          allowDecimals={false}
          domain={[0, "auto"]}
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          contentStyle={{
            background: "var(--card)",
            borderColor: "var(--border)",
            color: "var(--foreground)",
          }}
        />
        <Line
          name="Completion events"
          type="linear"
          dataKey="count"
          stroke="var(--primary)"
          strokeWidth={2}
          dot={{ r: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
