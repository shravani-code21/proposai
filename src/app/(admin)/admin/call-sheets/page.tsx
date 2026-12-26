import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Badge } from "@/components/ui/badge";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import {
  endOfDay,
  findDuplicateActiveCallers,
  startOfDay,
  type DuplicateContactInfo,
} from "@/lib/duplicate-leads";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CreateCallSheetForm } from "./create-call-sheet-form";
import { DuplicatesPanel } from "./duplicates-panel";
import { CallSheetUpload } from "@/components/calling/call-sheet-upload";

type Row = {
  id: string;
  name: string;
  project: string;
  assignee: string;
  allottedDate: Date;
  batchId: string | null;
  total: number;
  closed: number;
  pending: number;
  open: number;
  done: number;
  skipped: number;
  isCarryover: boolean;
  status: string;
  updatedAt: Date;
};

function parseDateFilter(raw?: string) {
  const todayStart = startOfDay();
  const todayEnd = endOfDay();

  if (raw === "today") {
    return {
      activeKey: "today",
      label: "Today",
      range: { gte: todayStart, lte: todayEnd },
    };
  }
  if (raw === "yesterday") {
    const yesterday = new Date(todayStart);
    yesterday.setDate(yesterday.getDate() - 1);
    return {
      activeKey: "yesterday",
      label: "Yesterday",
      range: { gte: startOfDay(yesterday), lte: endOfDay(yesterday) },
    };
  }
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      return {
        activeKey: raw,
        label: formatDate(parsed),
        range: { gte: startOfDay(parsed), lte: endOfDay(parsed) },
      };
    }
  }
  return {
    activeKey: "all",
    label: "All dates",
    range: undefined,
  };
}

export default async function AdminCallSheetsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const user = await requireSession();
  const tenantId = user.tenantId ?? undefined;
  const todayStart = startOfDay();
  const { activeKey, label: dateLabel, range } = parseDateFilter(date);

  const [sheets, projects, callers, duplicateMap] = await Promise.all([
    prisma.callSheet.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        ...(range ? { allottedDate: range } : {}),
      },
      orderBy: [{ allottedDate: "desc" }, { updatedAt: "desc" }],
      include: {
        project: true,
        assignedTo: true,
        items: { select: { status: true } },
      },
    }),
    prisma.project.findMany({
      where: tenantId ? { tenantId } : {},
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        role: { in: ["TELECALLER", "SALES_MANAGER", "FIELD_SALES"] },
        isActive: true,
      },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
    tenantId
      ? findDuplicateActiveCallers(tenantId)
      : Promise.resolve(new Map<string, DuplicateContactInfo>()),
  ]);

  const seenPhones = new Set<string>();
  const duplicateList: DuplicateContactInfo[] = [];
  for (const info of duplicateMap.values()) {
    if (info.isDuplicate && !seenPhones.has(info.phone)) {
      seenPhones.add(info.phone);
      duplicateList.push(info);
    }
  }

  const rows: Row[] = sheets.map((s) => {
    const pending = s.items.filter((i) => i.status === "PENDING").length;
    const open = s.items.filter((i) => i.status === "OPEN").length;
    const done = s.items.filter((i) => i.status === "DONE").length;
    const skipped = s.items.filter((i) => i.status === "SKIPPED").length;
    const closed = done + skipped;
    const total = s.items.length;
    return {
      id: s.id,
      name: s.name,
      project: s.project.name,
      assignee: s.assignedTo?.fullName ?? "Pool",
      allottedDate: s.allottedDate,
      batchId: s.batchId,
      total,
      closed,
      pending,
      open,
      done,
      skipped,
      isCarryover: s.allottedDate < todayStart && pending + open > 0,
      status: s.status,
      updatedAt: s.updatedAt,
    };
  });

  const assignedOnDate = rows.reduce((n, r) => n + r.total, 0);
  const closedOnDate = rows.reduce((n, r) => n + r.closed, 0);
  const pendingOnDate = rows.reduce((n, r) => n + r.pending + r.open, 0);
  const carryoverItems = rows
    .filter((r) => r.isCarryover)
    .reduce((n, r) => n + r.pending + r.open, 0);
  const closurePct =
    assignedOnDate > 0 ? Math.round((closedOnDate / assignedOnDate) * 100) : 0;

  const dateTabs = [
    { key: "all", label: "All", href: "/admin/call-sheets?date=all" },
    { key: "today", label: "Today", href: "/admin/call-sheets?date=today" },
    { key: "yesterday", label: "Yesterday", href: "/admin/call-sheets?date=yesterday" },
  ];

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Sheet",
      render: (r) => (
        <Link href={`/call-sheets/${r.id}`} className="font-medium text-accent-ink hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "project", header: "Project", render: (r) => r.project },
    { key: "assignee", header: "Caller", render: (r) => r.assignee },
    {
      key: "allottedDate",
      header: "Allotted Date",
      render: (r) => <span className="tabular-nums text-muted">{formatDate(r.allottedDate)}</span>,
    },
    {
      key: "batch",
      header: "Batch",
      render: (r) =>
        r.batchId ? (
          <Badge tone="neutral">{r.batchId.slice(0, 12)}</Badge>
        ) : (
          <span className="text-xs text-muted">—</span>
        ),
    },
    {
      key: "closedTotal",
      header: "Closed / Total",
      render: (r) => (
        <span className="text-xs font-medium tabular-nums text-ink">
          {r.closed} / {r.total}
        </span>
      ),
    },
    {
      key: "carryover",
      header: "Carryover",
      render: (r) =>
        r.isCarryover ? (
          <Badge tone="warning">Carryover ({r.pending + r.open})</Badge>
        ) : (
          <span className="text-xs text-muted">—</span>
        ),
    },
    {
      key: "queue",
      header: "Queue",
      render: (r) => (
        <span className="text-xs text-muted">
          <span className="font-semibold text-ink">{r.pending}</span> new ·{" "}
          <span className="font-semibold text-warning">{r.open}</span> retry ·{" "}
          <span className="font-semibold text-success">{r.done}</span> done ·{" "}
          <span className="font-semibold text-muted">{r.skipped}</span> skipped
        </span>
      ),
    },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    {
      key: "export",
      header: "Export",
      render: (r) => (
        <span className="flex items-center gap-2 text-xs font-medium">
          <a
            href={`/api/call-sheets/${r.id}/export?format=csv`}
            className="text-accent-ink hover:underline"
          >
            CSV
          </a>
          <span className="text-border-strong">·</span>
          <a
            href={`/api/call-sheets/${r.id}/export?format=xlsx`}
            className="text-accent-ink hover:underline"
          >
            Excel
          </a>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Call sheets"
        description="Build dial lists for telecallers. Unanswered numbers stay open for retry."
        actions={
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface p-1">
            {dateTabs.map((tab) => (
              <Link
                key={tab.key}
                href={tab.href}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  activeKey === tab.key
                    ? "bg-ink text-white"
                    : "text-muted hover:bg-bg hover:text-ink",
                )}
              >
                {tab.label}
              </Link>
            ))}
            {activeKey !== "all" && activeKey !== "today" && activeKey !== "yesterday" ? (
              <span className="rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent-ink">
                {activeKey}
              </span>
            ) : null}
          </div>
        }
      />

      <StatStrip
        items={[
          {
            label: "Assigned on date",
            value: String(assignedOnDate),
            hint: `${rows.length} sheet(s) · ${dateLabel}`,
          },
          {
            label: "Closed",
            value: String(closedOnDate),
            hint: `${closurePct}% closure rate`,
          },
          {
            label: "Pending / Carryover",
            value: String(pendingOnDate),
            hint: carryoverItems > 0 ? `${carryoverItems} carryover open` : "No carryover backlog",
          },
          {
            label: "Duplicate Callers",
            value: String(duplicateList.length),
            hint: duplicateList.length > 0 ? "Needs owner resolution" : "All contacts clean",
          },
        ]}
      />

      <DuplicatesPanel duplicates={duplicateList} />

      <div className="mb-6 grid gap-4">
        <CallSheetUpload projects={projects} callers={callers} />
        <CreateCallSheetForm projects={projects} callers={callers} />
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        emptyTitle="No call sheets yet"
        emptyDescription={
          activeKey !== "all" ? "No call sheets allotted for this date filter." : undefined
        }
      />
    </>
  );
}
