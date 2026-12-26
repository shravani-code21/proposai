"use client";

import { OpsBarChart, OpsLineChart, OpsPieChart, type ChartSeriesPoint, type ChartSlice } from "@/components/charts/ops-charts";

export function CpHomeCharts({
  stages,
  lockMix,
  byProject,
  lockTrend,
}: {
  stages: ChartSlice[];
  lockMix: ChartSlice[];
  byProject: ChartSeriesPoint[];
  lockTrend: ChartSeriesPoint[];
}) {
  return (
    <div className="mb-6 grid gap-6 lg:grid-cols-2">
      <OpsPieChart title="Lead stages" caption="Where your locked buyers sit today" data={stages} />
      <OpsPieChart title="Lock window" caption="Active exclusivity vs expired" data={lockMix} />
      <OpsBarChart
        title="Locks by project"
        caption="Which developments your firm is working"
        data={byProject}
        bars={[{ key: "locks", label: "Locks", color: "#7c3aed" }]}
      />
      <OpsLineChart
        title="New locks"
        caption="Referrals locked over the last 14 days"
        data={lockTrend}
        lines={[{ key: "locks", label: "Locks", color: "#7c3aed" }]}
      />
    </div>
  );
}
