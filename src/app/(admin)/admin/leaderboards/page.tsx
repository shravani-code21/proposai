import { PageHeader } from "@/components/patterns/page-header";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { LeaderboardCharts } from "./leaderboard-charts";

type Row = { id: string; name: string; leads: number; bookings: number; score: number };

export default async function AdminLeaderboardsPage() {
  const user = await requireSession();

  const executives = await prisma.user.findMany({
    where: {
      role: { in: ["SALES_MANAGER", "FIELD_SALES", "TELECALLER"] },
      ...(user.tenantId ? { tenantId: user.tenantId } : {}),
    },
    include: {
      _count: { select: { assignedLeads: true, salesBookings: true } },
    },
  });

  const rows: Row[] = executives
    .map((exec) => ({
      id: exec.id,
      name: exec.fullName,
      leads: exec._count.assignedLeads,
      bookings: exec._count.salesBookings,
      score: exec._count.salesBookings * 10 + exec._count.assignedLeads,
    }))
    .sort((a, b) => b.score - a.score);

  const rankedRows = rows.map((r, i) => ({ ...r, id: r.id, rank: i + 1 }));

  type RankedRow = Row & { rank: number };
  const rankedColumns: Column<RankedRow>[] = [
    { key: "rank", header: "#", render: (r) => String(r.rank), className: "w-12" },
    { key: "name", header: "Executive", render: (r) => r.name },
    { key: "leads", header: "Leads owned", render: (r) => String(r.leads) },
    { key: "bookings", header: "Bookings", render: (r) => String(r.bookings) },
    { key: "score", header: "Score", render: (r) => String(r.score) },
  ];

  return (
    <>
      <PageHeader
        title="Leaderboards"
        description="Bookings and pipeline ownership across the sales team."
      />
      <ListPanel className="mb-6 px-4 py-6 text-center">
        <p className="text-[13px] text-muted">Top performer</p>
        <p className="mt-1 text-[1.75rem] font-semibold tracking-tight text-ink">
          {rankedRows[0]?.name ?? "—"}
        </p>
      </ListPanel>
      {rankedRows.length > 0 ? <LeaderboardCharts rows={rankedRows} /> : null}
      <PageSection title="Rankings">
        <DataTable columns={rankedColumns} rows={rankedRows} />
      </PageSection>
    </>
  );
}
