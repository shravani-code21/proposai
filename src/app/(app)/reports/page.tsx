import { PageHeader } from "@/components/patterns/page-header";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { loadOpsDashboard } from "@/lib/dashboard-data";
import { OpsBarChart, OpsLineChart, OpsPieChart } from "@/components/charts/ops-charts";
import { ReportsCharts } from "./reports-charts";

const STAGE_ORDER = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SITE_VISIT",
  "NEGOTIATION",
  "TOKEN",
  "BOOKED",
  "LOST",
];

export default async function ReportsPage() {
  const { user } = await requireAppSession();

  const [stageGroups, bookingGroups, projects, dashboard] = await Promise.all([
    prisma.projectLead.groupBy({
      by: ["stage"],
      where: { tenantId: user.tenantId },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["projectId"],
      where: { tenantId: user.tenantId, status: { not: "CANCELLED" } },
      _count: { _all: true },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, name: true },
    }),
    loadOpsDashboard({
      tenantId: user.tenantId,
      userId: user.id,
      role: user.role,
      projectId: null,
    }),
  ]);

  const stageMap = Object.fromEntries(
    stageGroups.map((g) => [g.stage, g._count._all]),
  );
  const stageFunnel = STAGE_ORDER.filter((s) => (stageMap[s] ?? 0) > 0).map((s) => ({
    name: s.replace(/_/g, " "),
    value: stageMap[s] ?? 0,
  }));

  const projectNameById = Object.fromEntries(projects.map((p) => [p.id, p.name]));
  const bookingsByProject = bookingGroups
    .map((g) => ({
      name: projectNameById[g.projectId] ?? g.projectId,
      bookings: g._count._all,
    }))
    .sort((a, b) => b.bookings - a.bookings);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Leads in, follow-ups moving, and closures by project."
      />
      <ReportsCharts stageFunnel={stageFunnel} bookingsByProject={bookingsByProject} />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <OpsPieChart
          title="Source mix"
          caption="Which channels are filling the funnel"
          data={dashboard.sources}
        />
        <OpsPieChart
          title="Closure mix"
          caption="Token pending, booked, and cancelled"
          data={dashboard.bookings}
        />
        <OpsLineChart
          title="Activity over 14 days"
          caption="New leads, calls, visits, and closures"
          data={dashboard.activity}
          lines={[
            { key: "leads", label: "New leads", color: "#1d4ed8" },
            { key: "calls", label: "Calls", color: "#0f766e" },
            { key: "visits", label: "Visits", color: "#c2410c" },
            { key: "closures", label: "Closures", color: "#7c3aed" },
          ]}
        />
        <OpsBarChart
          title="Follow-up outcomes"
          caption="Last conversation result across worked leads"
          data={dashboard.dispositions.map((row) => ({ name: row.name, leads: row.value }))}
          bars={[{ key: "leads", label: "Leads", color: "#0f766e" }]}
        />
      </div>
    </>
  );
}
