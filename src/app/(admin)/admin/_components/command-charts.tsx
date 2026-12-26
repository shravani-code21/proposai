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

const ACCENT = "#2563eb";
const INK = "#0a0a0a";
const MUTED = "#6b7280";
const GRID = "#e5e7eb";

export function LeadsByProjectChart({
  data,
}: {
  data: { name: string; leads: number; booked: number }[];
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="name" tick={{ fill: MUTED, fontSize: 12 }} />
          <YAxis tick={{ fill: MUTED, fontSize: 12 }} />
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: "1px solid var(--border)",
              fontSize: 12,
            }}
          />
          <Legend />
          <Bar dataKey="leads" name="Leads" fill={ACCENT} radius={[4, 4, 0, 0]} />
          <Bar dataKey="booked" name="Booked" fill={INK} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CollectionsTrendChart({
  data,
}: {
  data: { month: string; collected: number; due: number }[];
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="month" tick={{ fill: MUTED, fontSize: 12 }} />
          <YAxis tick={{ fill: MUTED, fontSize: 12 }} />
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: "1px solid var(--border)",
              fontSize: 12,
            }}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="collected"
            name="Collected"
            stroke={ACCENT}
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="due"
            name="Due"
            stroke={MUTED}
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
