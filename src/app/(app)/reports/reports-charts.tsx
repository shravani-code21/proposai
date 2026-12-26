"use client";

import { OpsBarChart } from "@/components/charts/ops-charts";

export function ReportsCharts({
  stageFunnel,
  bookingsByProject,
}: {
  stageFunnel: { name: string; value: number }[];
  bookingsByProject: { name: string; bookings: number }[];
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <OpsBarChart
        title="Lead funnel by stage"
        caption="How far demand has moved through the agency"
        data={stageFunnel.map((row) => ({ name: row.name, leads: row.value }))}
        bars={[{ key: "leads", label: "Leads", color: "#1d4ed8" }]}
      />
      <OpsBarChart
        title="Closures by project"
        caption="Confirmed and live bookings"
        data={bookingsByProject}
        bars={[{ key: "bookings", label: "Bookings", color: "#0f766e" }]}
      />
    </div>
  );
}
