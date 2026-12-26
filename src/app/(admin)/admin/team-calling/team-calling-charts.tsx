"use client";

import { OpsBarChart, OpsLineChart, OpsPieChart } from "@/components/charts/ops-charts";

export function TeamCallingCharts({
  callers,
  connectMix,
}: {
  callers: { name: string; callsToday: number; connects: number; open: number }[];
  connectMix: { name: string; value: number }[];
}) {
  return (
    <div className="mb-6 grid gap-6 lg:grid-cols-2">
      <OpsBarChart
        title="Calls today by telecaller"
        caption="Who has already picked up the desk"
        data={callers.map((row) => ({ name: row.name.split(" ")[0], calls: row.callsToday }))}
        bars={[{ key: "calls", label: "Calls", color: "#1d4ed8" }]}
      />
      <OpsBarChart
        title="Open queue vs connects"
        caption="Work still waiting, against conversations that landed"
        data={callers.map((row) => ({
          name: row.name.split(" ")[0],
          open: row.open,
          connects: row.connects,
        }))}
        bars={[
          { key: "open", label: "Open leads", color: "#c2410c" },
          { key: "connects", label: "Connects (7d)", color: "#0f766e" },
        ]}
      />
      <OpsPieChart
        title="How last week’s calls ended"
        caption="Connected conversations against no-answer"
        data={connectMix}
      />
      <OpsLineChart
        title="Caller load"
        caption="Open names compared with calls made today"
        data={callers.map((row) => ({
          name: row.name.split(" ")[0],
          open: row.open,
          calls: row.callsToday,
        }))}
        lines={[
          { key: "open", label: "Open leads", color: "#c2410c" },
          { key: "calls", label: "Calls today", color: "#1d4ed8" },
        ]}
      />
    </div>
  );
}
