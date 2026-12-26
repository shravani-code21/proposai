import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { formatDate } from "@/lib/format";

type LeadRow = {
  id: string;
  name: string;
  stage: string;
  callStatus: string;
  disposition: string | null;
  attempts: number;
  followUp: Date | null;
};

type CallRow = {
  id: string;
  contact: string;
  outcome: string;
  calledAt: Date;
};

export default async function CallerDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const user = await requireSession();
  if (!isManagerOpsRole(user.role)) redirect("/admin");

  const caller = await prisma.user.findFirst({
    where: {
      id: userId,
      tenantId: user.tenantId ?? undefined,
      role: "TELECALLER",
    },
  });
  if (!caller) notFound();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [leads, calls, sheets, callsToday, possibleBuyers] = await Promise.all([
    prisma.projectLead.findMany({
      where: { assignedToId: caller.id, tenantId: user.tenantId ?? undefined },
      orderBy: [{ callStatus: "asc" }, { nextFollowUpAt: "asc" }],
      take: 80,
      include: { contact: true },
    }),
    prisma.callLog.findMany({
      where: { userId: caller.id },
      orderBy: { calledAt: "desc" },
      take: 40,
      include: { projectLead: { include: { contact: true } } },
    }),
    prisma.callSheet.findMany({
      where: { assignedToId: caller.id, tenantId: user.tenantId ?? undefined },
      orderBy: { updatedAt: "desc" },
      include: { project: true, _count: { select: { items: true } } },
    }),
    prisma.callLog.count({
      where: { userId: caller.id, calledAt: { gte: today } },
    }),
    prisma.projectLead.count({
      where: {
        assignedToId: caller.id,
        intentTag: "POSSIBLE_BUYER",
        tenantId: user.tenantId ?? undefined,
      },
    }),
  ]);

  const openQueue = leads.filter((l) =>
    ["OPEN", "IN_PROGRESS"].includes(l.callStatus),
  ).length;

  const leadRows: LeadRow[] = leads.map((l) => ({
    id: l.id,
    name: l.contact.fullName,
    stage: l.stage,
    callStatus: l.callStatus,
    disposition: l.lastDisposition,
    attempts: l.attemptCount,
    followUp: l.nextFollowUpAt,
  }));

  const callRows: CallRow[] = calls.map((c) => ({
    id: c.id,
    contact: c.projectLead.contact.fullName,
    outcome: c.outcome ?? "—",
    calledAt: c.calledAt,
  }));

  const leadCols: Column<LeadRow>[] = [
    {
      key: "name",
      header: "Lead",
      render: (r) => (
        <Link href={`/leads/${r.id}`} className="font-medium text-accent hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "stage", header: "Stage", render: (r) => <StatusBadge status={r.stage} kind="lead" /> },
    { key: "status", header: "Call", render: (r) => <StatusBadge status={r.callStatus} /> },
    {
      key: "disp",
      header: "Last result",
      render: (r) => (
        <span className="text-muted">
          {r.disposition ? r.disposition.replace(/_/g, " ").toLowerCase() : "—"}
        </span>
      ),
    },
    { key: "attempts", header: "Attempts", render: (r) => String(r.attempts) },
    {
      key: "fu",
      header: "Follow-up",
      render: (r) =>
        r.followUp ? (
          <span className="tabular-nums text-muted">{formatDate(r.followUp, "dd MMM HH:mm")}</span>
        ) : (
          "—"
        ),
    },
  ];

  const callCols: Column<CallRow>[] = [
    { key: "contact", header: "Contact", render: (r) => r.contact },
    {
      key: "outcome",
      header: "Outcome",
      render: (r) => <span className="capitalize text-muted">{r.outcome.replace(/_/g, " ").toLowerCase()}</span>,
    },
    {
      key: "when",
      header: "When",
      render: (r) => (
        <span className="tabular-nums text-muted">{formatDate(r.calledAt, "dd MMM HH:mm")}</span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={caller.fullName}
        description={`${caller.email} · Telecaller`}
        actions={
          <div className="flex items-center gap-1">
            <Link
              href="/admin/team-calling"
              className="rounded-[10px] px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-bg hover:text-ink"
            >
              Team
            </Link>
            <Link
              href="/assign"
              className="rounded-[10px] bg-accent px-3 py-2 text-sm font-semibold text-white transition-transform hover:bg-accent-hover active:scale-[0.97]"
            >
              Assign more
            </Link>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: "Calls today", value: String(callsToday) },
          { label: "Open queue", value: String(openQueue) },
          { label: "Owned leads", value: String(leads.length) },
          { label: "Possible buyers", value: String(possibleBuyers) },
        ]}
      />

      <section className="mb-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-ink">Call sheets</h2>
          <span className="text-xs text-muted">{sheets.length} active</span>
        </div>
        {sheets.length === 0 ? (
          <p className="text-sm text-muted">No sheets assigned yet.</p>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
            {sheets.map((s, i) => (
              <li key={s.id} className={i > 0 ? "border-t border-border" : undefined}>
                <Link
                  href={`/call-sheets/${s.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-bg/80"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium text-ink">{s.name}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">
                      {s.project.name} · {s._count.items} leads
                    </p>
                  </div>
                  <StatusBadge status={s.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-[15px] font-semibold text-ink">Assigned leads</h2>
        <DataTable columns={leadCols} rows={leadRows} emptyTitle="No leads assigned" />
      </section>

      <section>
        <h2 className="mb-3 text-[15px] font-semibold text-ink">Recent calls</h2>
        <DataTable columns={callCols} rows={callRows} emptyTitle="No calls logged yet" />
      </section>
    </>
  );
}
