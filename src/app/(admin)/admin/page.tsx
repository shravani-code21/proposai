import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { loadOpsDashboard } from "@/lib/dashboard-data";
import { OpsBarChart, OpsLineChart, OpsPieChart } from "@/components/charts/ops-charts";

export default async function AdminCommandCenterPage() {
  const user = await requireSession();
  const tenantId = user.tenantId ?? undefined;
  const tenantWhere = tenantId ? { tenantId } : {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const projects = await prisma.project.findMany({
    where: tenantWhere,
    include: {
      _count: { select: { projectLeads: true, bookings: true } },
    },
  });

  const [leads, bookings, callsToday, openQueue, overdueFollowUps, dashboard] =
    await Promise.all([
      prisma.projectLead.count({ where: tenantWhere }),
      prisma.booking.count({ where: { ...tenantWhere, status: "BOOKED" } }),
      prisma.callLog.count({
        where: {
          calledAt: { gte: today },
          projectLead: tenantWhere,
        },
      }),
      prisma.projectLead.count({
        where: { ...tenantWhere, callStatus: { in: ["OPEN", "IN_PROGRESS"] } },
      }),
      prisma.projectLead.count({
        where: {
          ...tenantWhere,
          callStatus: { in: ["OPEN", "IN_PROGRESS"] },
          nextFollowUpAt: { lt: today },
        },
      }),
      user.tenantId
        ? loadOpsDashboard({
            tenantId: user.tenantId,
            userId: user.id,
            role: user.role,
            projectId: null,
          })
        : Promise.resolve(null),
    ]);

  const chartData = projects.map((p) => ({
    name: p.name.split(" ")[0],
    leads: p._count.projectLeads,
    booked: p._count.bookings,
  }));

  return (
    <>
      <PageHeader
        title="Command center"
        description="Leads, follow-ups, and closures across every project."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/assign" className={cn(buttonVariants({ variant: "gold", size: "sm" }))}>
              Assign work
            </Link>
            <Link
              href="/admin/team-calling"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Team calling
            </Link>
            <Link href="/admin/audit" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              Audit trail
            </Link>
          </div>
        }
      />
      <StatStrip
        items={[
          { label: "Total leads", value: String(leads) },
          { label: "Calls today", value: String(callsToday), hint: `${openQueue} open queue` },
          { label: "Overdue follow-ups", value: String(overdueFollowUps) },
          { label: "Closed bookings", value: String(bookings) },
        ]}
      />
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <OpsBarChart
          title="Leads vs closures by project"
          caption="Where demand is sitting, and where it closed"
          data={chartData.length ? chartData : [{ name: "—", leads: 0, booked: 0 }]}
          bars={[
            { key: "leads", label: "Leads", color: "#1d4ed8" },
            { key: "booked", label: "Closures", color: "#0f766e" },
          ]}
        />
        <OpsLineChart
          title="Leads, follow-ups, closures"
          caption="New leads, calls, visits, and closures over 14 days"
          data={dashboard?.activity ?? []}
          lines={[
            { key: "leads", label: "New leads", color: "#1d4ed8" },
            { key: "calls", label: "Calls", color: "#0f766e" },
            { key: "visits", label: "Visits", color: "#c2410c" },
            { key: "closures", label: "Closures", color: "#7c3aed" },
          ]}
        />
        <OpsPieChart
          title="Lead funnel"
          caption="Where demand is sitting across the workspace"
          data={dashboard?.stages ?? []}
        />
        <OpsPieChart
          title="Lead sources"
          caption="Meta, portals, walk-in, referral, and channel partners"
          data={dashboard?.sources ?? []}
        />
        <OpsPieChart
          title="Closure mix"
          caption="Token pending, booked, and cancelled"
          data={dashboard?.bookings ?? []}
        />
        <OpsBarChart
          title="Follow-up outcomes"
          caption="Last conversation result on worked leads"
          data={(dashboard?.dispositions ?? []).map((s) => ({ name: s.name, leads: s.value }))}
          bars={[{ key: "leads", label: "Leads", color: "#0f766e" }]}
        />
      </div>
    </>
  );
}
