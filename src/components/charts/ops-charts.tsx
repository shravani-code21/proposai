"use client";

import { useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type ChartSlice = { name: string; value: number };
export type ChartSeriesPoint = { name: string; [key: string]: string | number };

export const CHART_COLORS = [
  "#111110",
  "#1d4ed8",
  "#0f766e",
  "#b45309",
  "#475569",
  "#6d28d9",
  "#be123c",
  "#0369a1",
  "#57534e",
  "#0e7490",
];
const MUTED = "#78776e";
const GRID = "#eceae3";
const CHART_HEIGHT = 240;

function formatNumber(value: number) {
  return value.toLocaleString("en-IN");
}

function shortLabel(value: string, max = 14) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function ChartCard({
  title,
  caption,
  children,
}: {
  title: string;
  caption: string;
  children: ReactNode;
}) {
  return (
    <section className="relative flex h-full flex-col overflow-visible rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.03)]">
      <div className="border-b border-border/80 px-5 py-3.5">
        <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{caption}</p>
      </div>
      <div className="flex flex-1 flex-col overflow-visible p-5">{children}</div>
    </section>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center rounded-xl bg-bg text-[13px] text-muted" style={{ height: CHART_HEIGHT }}>
      {label}
    </div>
  );
}

function LegendList({
  items,
  activeIndex,
}: {
  items: { name: string; value?: number; color: string }[];
  activeIndex?: number | null;
}) {
  return (
    <ul className="grid gap-1.5">
      {items.map((item, index) => {
        const active = activeIndex === index;
        return (
          <li
            key={`${item.name}-${index}`}
            className={`flex items-center justify-between gap-3 rounded-md px-1.5 py-0.5 text-[12px] ${
              active ? "bg-bg font-medium" : ""
            }`}
          >
            <span className="flex min-w-0 items-center gap-2 text-ink-soft">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
              <span className="truncate">{item.name}</span>
            </span>
            {item.value != null ? (
              <span className="tabular-nums font-medium text-ink">{formatNumber(item.value)}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function hasSliceData(data: ChartSlice[]) {
  return data.some((row) => row.value > 0);
}

function hasSeriesData(data: ChartSeriesPoint[], keys: string[]) {
  return data.some((row) => keys.some((key) => Number(row[key] ?? 0) > 0));
}

type TooltipEntry = {
  name?: string | number;
  value?: string | number;
  color?: string;
  fill?: string;
  dataKey?: string | number;
  payload?: { name?: string; fill?: string; value?: number; percent?: number };
};

function ChartTooltip({
  active,
  payload,
  label,
  total,
}: {
  active?: boolean;
  payload?: readonly TooltipEntry[];
  label?: string | number;
  total?: number;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-[156px] rounded-lg border border-border-strong bg-white px-3 py-2.5 shadow-[0_12px_28px_-8px_rgba(17,17,16,0.18)]">
      {label != null && label !== "" ? (
        <p className="mb-1 text-[11px] font-medium text-muted">{String(label)}</p>
      ) : null}
      {payload.map((entry, index) => {
        const sliceName =
          (typeof entry.name === "string" && entry.name !== "value" ? entry.name : null) ||
          (typeof entry.payload?.name === "string" && entry.payload.name) ||
          (typeof entry.dataKey === "string" ? entry.dataKey : null) ||
          "Value";
        const color = entry.color || entry.fill || entry.payload?.fill || CHART_COLORS[index % CHART_COLORS.length];
        const value = Number(entry.value ?? 0);
        const percent =
          total && total > 0
            ? Math.round((value / total) * 100)
            : typeof entry.payload?.percent === "number"
              ? Math.round(entry.payload.percent * 100)
              : null;
        return (
          <div key={`${sliceName}-${index}`} className="grid gap-0.5">
            <p className="flex items-center justify-between gap-4 text-[12px] text-ink">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                {sliceName}
              </span>
              <span className="tabular-nums font-semibold">{formatNumber(value)}</span>
            </p>
            {percent != null ? <p className="pl-3.5 text-[11px] text-muted">{percent}% of total</p> : null}
          </div>
        );
      })}
    </div>
  );
}

const tooltipProps = {
  wrapperStyle: { zIndex: 50, outline: "none", pointerEvents: "none" as const },
  allowEscapeViewBox: { x: true, y: true },
  offset: 16,
  isAnimationActive: false as const,
};

function PieSlice(
  props: {
    cx?: number;
    cy?: number;
    innerRadius?: number;
    outerRadius?: number;
    startAngle?: number;
    endAngle?: number;
    fill?: string;
    isActive?: boolean;
  },
  dimOthers: boolean,
) {
  const active = Boolean(props.isActive);
  return (
    <Sector
      cx={Number(props.cx ?? 0)}
      cy={Number(props.cy ?? 0)}
      innerRadius={Number(props.innerRadius ?? 0)}
      outerRadius={Number(props.outerRadius ?? 0) + (active ? 6 : 0)}
      startAngle={Number(props.startAngle ?? 0)}
      endAngle={Number(props.endAngle ?? 0)}
      fill={typeof props.fill === "string" ? props.fill : CHART_COLORS[0]}
      stroke="#ffffff"
      strokeWidth={2}
      fillOpacity={dimOthers && !active ? 0.34 : 1}
    />
  );
}

export function OpsPieChart({
  title,
  caption,
  data,
}: {
  title: string;
  caption: string;
  data: ChartSlice[];
}) {
  const slices = data.filter((row) => row.value > 0);
  const total = slices.reduce((sum, row) => sum + row.value, 0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeSlice = activeIndex != null ? slices[activeIndex] : null;
  const activePercent = activeSlice && total > 0 ? Math.round((activeSlice.value / total) * 100) : null;

  return (
    <ChartCard title={title} caption={caption}>
      {!hasSliceData(data) ? (
        <EmptyChart label="Nothing to chart yet" />
      ) : (
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_156px]">
          <div className="relative mx-auto aspect-square w-full max-w-[228px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="84%"
                  paddingAngle={2.5}
                  stroke="#fff"
                  strokeWidth={2}
                  isAnimationActive={false}
                  onMouseEnter={(_, index) => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                  shape={(props) => PieSlice(props, activeIndex != null)}
                >
                  {slices.map((slice, index) => (
                    <Cell key={`${slice.name}-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  {...tooltipProps}
                  cursor={false}
                  position={{ x: 8, y: -58 }}
                  content={(props) => (
                    <ChartTooltip
                      active={props.active}
                      payload={props.payload as unknown as TooltipEntry[] | undefined}
                      label={props.label}
                      total={total}
                    />
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="max-w-[108px] text-center">
                {activeSlice ? (
                  <>
                    <p className="line-clamp-2 text-[11px] font-medium leading-tight text-ink">{activeSlice.name}</p>
                    <p className="text-[1.25rem] font-semibold tabular-nums tracking-tight text-ink">
                      {formatNumber(activeSlice.value)}
                    </p>
                    <p className="text-[11px] text-muted">{activePercent}% of total</p>
                  </>
                ) : (
                  <>
                    <p className="text-[1.25rem] font-semibold tabular-nums tracking-tight text-ink">
                      {formatNumber(total)}
                    </p>
                    <p className="text-[11px] uppercase tracking-wide text-muted">Total</p>
                  </>
                )}
              </div>
            </div>
          </div>
          <LegendList
            activeIndex={activeIndex}
            items={slices.map((slice, index) => ({
              name: slice.name,
              value: slice.value,
              color: CHART_COLORS[index % CHART_COLORS.length],
            }))}
          />
        </div>
      )}
    </ChartCard>
  );
}

export function OpsBarChart({
  title,
  caption,
  data,
  bars,
}: {
  title: string;
  caption: string;
  data: ChartSeriesPoint[];
  bars: { key: string; label: string; color?: string }[];
}) {
  const crowded = data.length > 5;
  return (
    <ChartCard title={title} caption={caption}>
      {!hasSeriesData(
        data,
        bars.map((bar) => bar.key),
      ) ? (
        <EmptyChart label="Nothing to chart yet" />
      ) : (
        <>
          <div className="w-full overflow-visible" style={{ height: CHART_HEIGHT }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: crowded ? 18 : 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: MUTED }}
                  tickFormatter={(value) => shortLabel(String(value), crowded ? 10 : 14)}
                  interval={0}
                  angle={crowded ? -24 : 0}
                  textAnchor={crowded ? "end" : "middle"}
                  height={crowded ? 48 : 28}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: MUTED }}
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  {...tooltipProps}
                  cursor={{ fill: "rgba(29, 78, 216, 0.08)" }}
                  content={(props) => (
                    <ChartTooltip
                      active={props.active}
                      payload={props.payload as unknown as TooltipEntry[] | undefined}
                      label={props.label}
                    />
                  )}
                />
                {bars.map((bar, index) => (
                  <Bar
                    key={bar.key}
                    dataKey={bar.key}
                    name={bar.label}
                    fill={bar.color ?? CHART_COLORS[index % CHART_COLORS.length]}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          {bars.length > 1 ? (
            <div className="mt-3">
              <LegendList
                items={bars.map((bar, index) => ({
                  name: bar.label,
                  color: bar.color ?? CHART_COLORS[index % CHART_COLORS.length],
                }))}
              />
            </div>
          ) : null}
        </>
      )}
    </ChartCard>
  );
}

export function OpsLineChart({
  title,
  caption,
  data,
  lines,
}: {
  title: string;
  caption: string;
  data: ChartSeriesPoint[];
  lines: { key: string; label: string; color?: string; dashed?: boolean }[];
}) {
  return (
    <ChartCard title={title} caption={caption}>
      {!hasSeriesData(
        data,
        lines.map((line) => line.key),
      ) ? (
        <EmptyChart label="Nothing to chart yet" />
      ) : (
        <>
          <div className="w-full overflow-visible" style={{ height: CHART_HEIGHT }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: MUTED }}
                  interval="preserveStartEnd"
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: MUTED }}
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  {...tooltipProps}
                  content={(props) => (
                    <ChartTooltip
                      active={props.active}
                      payload={props.payload as unknown as TooltipEntry[] | undefined}
                      label={props.label}
                    />
                  )}
                />
                {lines.map((line, index) => (
                  <Line
                    key={line.key}
                    type="monotone"
                    dataKey={line.key}
                    name={line.label}
                    stroke={line.color ?? CHART_COLORS[index % CHART_COLORS.length]}
                    strokeWidth={2.25}
                    strokeDasharray={line.dashed ? "5 4" : undefined}
                    dot={false}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3">
            <LegendList
              items={lines.map((line, index) => ({
                name: line.label,
                color: line.color ?? CHART_COLORS[index % CHART_COLORS.length],
              }))}
            />
          </div>
        </>
      )}
    </ChartCard>
  );
}
