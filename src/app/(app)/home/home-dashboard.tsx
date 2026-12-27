"use client";

import { OpsBarChart, OpsLineChart, OpsPieChart, type ChartSeriesPoint, type ChartSlice } from "@/components/charts/ops-charts";

export function HomeDashboardCharts({
  role,
  stages,
  sources,
  inventory,
  bookings,
  visits,
  dispositions,
  activity,
}: {
  role: string;
  stages: ChartSlice[];
  sources: ChartSlice[];
  inventory: ChartSlice[];
  bookings: ChartSlice[];
  visits: ChartSlice[];
  dispositions: ChartSlice[];
  activity: ChartSeriesPoint[];
}) {
  const isCaller = role === "TELECALLER";
  const isField = role === "FIELD_SALES";
  const isAccounts = role === "ACCOUNTS";
  const isPostSales = role === "POST_SALES";
  const isEngineer = role === "SITE_ENGINEER";
  const isCpManager = role === "CP_MANAGER";

  if (isCaller) {
    return (
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <OpsPieChart title="Last call outcomes" caption="How conversations are closing" data={dispositions} />
        <OpsLineChart
          title="Calling rhythm"
          caption="Calls logged over the last 14 days"
          data={activity}
          lines={[{ key: "calls", label: "Calls", color: "#1d4ed8" }]}
        />
        <OpsPieChart title="My pipeline" caption="Assigned leads by stage" data={stages} />
        <OpsBarChart
          title="Lead sources in my queue"
          caption="Where assigned leads came from"
          data={sources.map((s) => ({ name: s.name, leads: s.value }))}
          bars={[{ key: "leads", label: "Leads", color: "#1d4ed8" }]}
        />
      </div>
    );
  }

  if (isField) {
    return (
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <OpsPieChart title="Visit outcomes" caption="Site-visit results" data={visits} />
        <OpsLineChart
          title="Gallery traffic"
          caption="Visits scheduled over the last 14 days"
          data={activity}
          lines={[{ key: "visits", label: "Visits", color: "#0f766e" }]}
        />
        <OpsBarChart
          title="Funnel after the visit"
          caption="Leads sitting in each stage"
          data={stages.map((s) => ({ name: s.name, leads: s.value }))}
          bars={[{ key: "leads", label: "Leads", color: "#1d4ed8" }]}
        />
        <OpsPieChart title="Closure mix" caption="Token, booked, and cancelled" data={bookings} />
      </div>
    );
  }

  if (isAccounts || isPostSales) {
    return (
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <OpsPieChart title="Closure mix" caption="Token pending, booked, cancelled" data={bookings} />
        <OpsBarChart
          title="Files by status"
          caption="Homes still waiting to close, and homes already closed"
          data={bookings.map((s) => ({ name: s.name, bookings: s.value }))}
          bars={[{ key: "bookings", label: "Bookings", color: "#0f766e" }]}
        />
        <OpsLineChart
          title="Closures over 14 days"
          caption="Tokens and confirmed bookings"
          data={activity}
          lines={[{ key: "closures", label: "Closures", color: "#1d4ed8" }]}
        />
        <OpsPieChart title="Lead stages still open" caption="Demand that has not closed yet" data={stages} />
      </div>
    );
  }

  if (isEngineer) {
    return (
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <OpsPieChart title="Unit status" caption="Available, held, or booked" data={inventory} />
        <OpsBarChart
          title="Inventory on the stacking plan"
          caption="What site can still show"
          data={inventory.map((s) => ({ name: s.name, units: s.value }))}
          bars={[{ key: "units", label: "Units", color: "#2563eb" }]}
        />
        <OpsPieChart title="Closure mix" caption="Token, booked, cancelled" data={bookings} />
        <OpsLineChart
          title="Site traffic"
          caption="Visits scheduled over the last 14 days"
          data={activity}
          lines={[{ key: "visits", label: "Visits", color: "#c2410c" }]}
        />
      </div>
    );
  }

  if (isCpManager) {
    return (
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <OpsPieChart title="Partner lead sources" caption="Where referred buyers are coming from" data={sources} />
        <OpsPieChart title="Partner pipeline" caption="Stage mix across referred leads" data={stages} />
        <OpsBarChart
          title="Funnel after referral"
          caption="How partner-sourced leads are converting"
          data={stages.map((s) => ({ name: s.name, leads: s.value }))}
          bars={[{ key: "leads", label: "Leads", color: "#6d28d9" }]}
        />
        <OpsLineChart
          title="Referral demand"
          caption="New leads, visits, and closures over 14 days"
          data={activity}
          lines={[
            { key: "leads", label: "New leads", color: "#6d28d9" },
            { key: "visits", label: "Visits", color: "#0f766e" },
            { key: "closures", label: "Closures", color: "#1d4ed8" },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="mb-8 grid gap-6 lg:grid-cols-2">
      <OpsPieChart title="Lead funnel" caption="Where every live lead sits today" data={stages} />
      <OpsPieChart title="Lead sources" caption="Meta, portals, walk-in, referral, CP" data={sources} />
      <OpsLineChart
        title="Leads, follow-ups, closures"
        caption="New leads, calls, visits, and closures over 14 days"
        data={activity}
        lines={[
          { key: "leads", label: "New leads", color: "#111110" },
          { key: "calls", label: "Calls", color: "#1d4ed8" },
          { key: "visits", label: "Visits", color: "#0f766e" },
          { key: "closures", label: "Closures", color: "#b45309" },
        ]}
      />
      <OpsBarChart
        title="Pipeline by stage"
        caption="How far each lead has moved"
        data={stages.map((s) => ({ name: s.name, leads: s.value }))}
        bars={[{ key: "leads", label: "Leads", color: "#111110" }]}
      />
      <OpsPieChart title="Closure mix" caption="Token pending, booked, cancelled" data={bookings} />
      <OpsBarChart
        title="Follow-up outcomes"
        caption="Last conversation result on worked leads"
        data={dispositions.map((s) => ({ name: s.name, leads: s.value }))}
        bars={[{ key: "leads", label: "Leads", color: "#0f766e" }]}
      />
    </div>
  );
}
