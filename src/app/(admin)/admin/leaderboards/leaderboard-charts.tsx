"use client";

import { OpsBarChart, OpsLineChart, OpsPieChart } from "@/components/charts/ops-charts";

export function LeaderboardCharts({
  rows,
}: {
  rows: { name: string; leads: number; bookings: number; score: number }[];
}) {
  const top = rows.slice(0, 8);
  const booked = rows.reduce((sum, row) => sum + row.bookings, 0);
  const owned = rows.reduce((sum, row) => sum + row.leads, 0);

  return (
    <div className="mb-6 grid gap-6 lg:grid-cols-2">
      <OpsBarChart
        title="Bookings by executive"
        caption="Who is converting the list into homes sold"
        data={top.map((row) => ({ name: row.name.split(" ")[0], bookings: row.bookings }))}
        bars={[{ key: "bookings", label: "Bookings", color: "#0f766e" }]}
      />
      <OpsBarChart
        title="Leads owned"
        caption="How the working list is spread across the team"
        data={top.map((row) => ({ name: row.name.split(" ")[0], leads: row.leads }))}
        bars={[{ key: "leads", label: "Leads", color: "#1d4ed8" }]}
      />
      <OpsPieChart
        title="Team book vs list"
        caption="Bookings against leads still sitting with the team"
        data={[
          { name: "Bookings", value: booked },
          { name: "Leads owned", value: owned },
        ]}
      />
      <OpsLineChart
        title="Score across the board"
        caption="Bookings weigh more than names on the list"
        data={top.map((row) => ({ name: row.name.split(" ")[0], score: row.score }))}
        lines={[{ key: "score", label: "Score", color: "#c2410c" }]}
      />
    </div>
  );
}
