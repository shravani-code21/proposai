import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { ActiveProjectBar } from "@/components/patterns/active-project-bar";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { Badge } from "@/components/ui/badge";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/duplicate-leads";
import { formatDate } from "@/lib/format";
import { getActiveProjectId } from "@/lib/project-context";
import { canExport, ROLE_LABELS, type Role } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import {
  ManagerCallSheetsView,
  type CallerSummaryCard,
  type CallSheetListRow,
} from "./manager-call-sheets-view";

type CallerRow = {
  id: string;
  name: string;
  allottedDate: Date;
  total: number;
  closed: number;
  pending: number;
  open: number;
  isCarryover: boolean;
};

function parseDateFilter(raw?: string) {
  const todayStart = startOfDay();
  const todayEnd = endOfDay();

  if (raw === "today") {
    return {
      activeKey: "today",
      range: { gte: todayStart, lte: todayEnd },
    };
  }
  if (raw === "yesterday") {
    const yesterday = new Date(todayStart);
    yesterday.setDate(yesterday.getDate() - 1);
    return {
      activeKey: "yesterday",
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
        range: { gte: startOfDay(parsed), lte: endOfDay(parsed) },
      };
    }
  }
  return {
    activeKey: "all",
    range: undefined,
  };
}

function toDayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default async function CallSheetsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string; callerId?: string }>;
}) {
  const { date, view, callerId } = await searchParams;
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();
  const isCaller = user.role === "TELECALLER";
  const showExport = canExport(user.role);
  const todayStart = startOfDay();
  const todayEnd = endOfDay();
  const { activeKey, range } = parseDateFilter(date);
  const initialView: "list" | "grid" =
    view === "grid" || Boolean(callerId) ? "grid" : "list";

  const where = {
    tenantId: user.tenantId ?? undefined,
    ...(activeProjectId ? { projectId: activeProjectId } : {}),
    ...(range ? { allottedDate: range } : {}),
    ...(isCaller
      ? { OR: [{ assignedToId: user.id }, { assignedToId: null }] }
      : {}),
  };

  const [sheets, activeProject, teamUsers, allSheetsForCallers, todayCallsByUser] =
    await Promise.all([
      prisma.callSheet.findMany({
        where,
        orderBy: [{ allottedDate: "desc" }, { updatedAt: "desc" }],
        include: {
          project: true,
          assignedTo: { select: { id: true, fullName: true } },
          items: { select: { status: true } },
        },
      }),
      activeProjectId
        ? prisma.project.findFirst({
            where: { id: activeProjectId, tenantId: user.tenantId ?? undefined },
            select: { name: true },
          })
        : Promise.resolve(null),
      !isCaller
        ? prisma.user.findMany({
            where: {
              ...(user.tenantId ? { tenantId: user.tenantId } : {}),
              role: "TELECALLER",
              isActive: true,
            },
            orderBy: { fullName: "asc" },
            select: { id: true, fullName: true, email: true, role: true },
          })
        : Promise.resolve([]),
      !isCaller
        ? prisma.callSheet.findMany({
            where: {
              tenantId: user.tenantId ?? undefined,
              ...(activeProjectId ? { projectId: activeProjectId } : {}),
            },
            orderBy: [{ allottedDate: "desc" }],
            include: {
              assignedTo: { select: { id: true, fullName: true, email: true, role: true } },
              items: { select: { status: true } },
            },
          })
        : Promise.resolve([]),
      !isCaller
        ? prisma.callLog.groupBy({
            by: ["userId"],
            where: {
              calledAt: { gte: todayStart, lte: todayEnd },
              user: user.tenantId ? { tenantId: user.tenantId } : undefined,
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

  function buildDateHref(key: string) {
    const params = new URLSearchParams();
    params.set("date", key);
    if (!isCaller && initialView === "grid") params.set("view", "grid");
    if (!isCaller && callerId) params.set("callerId", callerId);
    return `/call-sheets?${params.toString()}`;
  }

  const dateTabs = [
    { key: "all", label: "All", href: buildDateHref("all") },
    { key: "today", label: "Today", href: buildDateHref("today") },
    { key: "yesterday", label: "Yesterday", href: buildDateHref("yesterday") },
  ];

  if (isCaller) {
    const callerRows: CallerRow[] = sheets.map((s) => {
      const pending = s.items.filter((i) => i.status === "PENDING").length;
      const open = s.items.filter((i) => i.status === "OPEN").length;
      const done = s.items.filter((i) => i.status === "DONE").length;
      const skipped = s.items.filter((i) => i.status === "SKIPPED").length;
      const closed = done + skipped;
      const total = s.items.length;
      return {
        id: s.id,
        name: s.name,
        allottedDate: s.allottedDate,
        total,
        closed,
        pending,
        open,
        isCarryover: s.allottedDate < todayStart && pending + open > 0,
      };
    });

    const callerColumns: Column<CallerRow>[] = [
      {
        key: "name",
        header: "Sheet",
        render: (r) => (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/call-sheets/${r.id}`}
              className="font-semibold text-accent-ink hover:underline"
            >
              {r.name}
            </Link>
            {r.isCarryover ? <Badge tone="warning">Carryover</Badge> : null}
          </div>
        ),
      },
      {
        key: "allottedDate",
        header: "Date",
        render: (r) => (
          <span className="tabular-nums text-muted">{formatDate(r.allottedDate)}</span>
        ),
      },
      {
        key: "left",
        header: "Remaining",
        render: (r) => (
          <span className="text-xs font-medium tabular-nums text-ink">
            {r.pending + r.open} left
            <span className="ml-1.5 text-muted">· {r.closed} done</span>
          </span>
        ),
      },
      {
        key: "open",
        header: "Action",
        render: (r) => (
          <Link
            href={`/call-sheets/${r.id}`}
            className="font-semibold text-accent hover:underline"
          >
            Start calling →
          </Link>
        ),
      },
    ];

    return (
      <>
        <PageHeader
          title="Call sheets"
          description="Work your dial list. No-answer stays open for the next attempt."
          actions={
            <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-1.5">
              {dateTabs.map((tab) => (
                <Link
                  key={tab.key}
                  href={tab.href}
                  className={cn(
                    "rounded-lg px-3 py-2 text-center text-xs font-semibold transition-colors sm:py-1.5",
                    activeKey === tab.key
                      ? "bg-ink text-white"
                      : "text-muted hover:bg-bg hover:text-ink",
                  )}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          }
        />
        <DataTable
          columns={callerColumns}
          rows={callerRows}
          emptyTitle="No call sheets assigned"
          emptyDescription={
            activeKey !== "all"
              ? "No call sheets allotted for this date filter."
              : "Ask your manager to create a calling sheet for this project."
          }
        />
      </>
    );
  }

  // Manager / non-caller explorer view
  const managerRows: CallSheetListRow[] = sheets.map((s) => {
    const pending = s.items.filter((i) => i.status === "PENDING").length;
    const open = s.items.filter((i) => i.status === "OPEN").length;
    const done = s.items.filter((i) => i.status === "DONE").length;
    const skipped = s.items.filter((i) => i.status === "SKIPPED").length;
    const closed = done + skipped;
    const total = s.items.length;
    const isToday = s.allottedDate >= todayStart && s.allottedDate <= todayEnd;
    return {
      id: s.id,
      name: s.name,
      project: s.project.name,
      assignedToId: s.assignedToId,
      assignee: s.assignedTo?.fullName ?? "Pool",
      allottedDateIso: s.allottedDate.toISOString(),
      dayKey: toDayKey(s.allottedDate),
      dayLabel: formatDate(s.allottedDate),
      total,
      closed,
      pending,
      open,
      done,
      skipped,
      isCarryover: s.allottedDate < todayStart && pending + open > 0,
      isToday,
      status: s.status,
      updatedAtIso: s.updatedAt.toISOString(),
    };
  });

  const callsMap = new Map(todayCallsByUser.map((c) => [c.userId, c._count._all]));
  const callerMap = new Map<string, CallerSummaryCard>();

  for (const u of teamUsers) {
    callerMap.set(u.id, {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      roleLabel: ROLE_LABELS[u.role as Role] ?? u.role,
      callsToday: callsMap.get(u.id) ?? 0,
      sheetCount: 0,
      assignedTodayCount: 0,
      totalLeads: 0,
      closedLeads: 0,
      remainingLeads: 0,
      carryoverLeads: 0,
      latestDateIso: null,
    });
  }

  for (const s of allSheetsForCallers) {
    const cid = s.assignedToId ?? "pool";
    let card = callerMap.get(cid);
    if (!card) {
      card = {
        id: cid,
        fullName: s.assignedTo?.fullName ?? "Unassigned pool",
        email: s.assignedTo?.email ?? "Shared queue",
        roleLabel: s.assignedTo
          ? ROLE_LABELS[s.assignedTo.role as Role] ?? s.assignedTo.role
          : "Pool",
        callsToday: s.assignedToId ? callsMap.get(s.assignedToId) ?? 0 : 0,
        sheetCount: 0,
        assignedTodayCount: 0,
        totalLeads: 0,
        closedLeads: 0,
        remainingLeads: 0,
        carryoverLeads: 0,
        latestDateIso: null,
      };
      callerMap.set(cid, card);
    }

    const pending = s.items.filter((i) => i.status === "PENDING").length;
    const open = s.items.filter((i) => i.status === "OPEN").length;
    const done = s.items.filter((i) => i.status === "DONE").length;
    const skipped = s.items.filter((i) => i.status === "SKIPPED").length;
    const total = s.items.length;
    const closed = done + skipped;
    const remaining = pending + open;
    const isToday = s.allottedDate >= todayStart && s.allottedDate <= todayEnd;
    const isCarryover = s.allottedDate < todayStart && remaining > 0;

    card.sheetCount += 1;
    card.totalLeads += total;
    card.closedLeads += closed;
    card.remainingLeads += remaining;
    if (isToday) card.assignedTodayCount += total;
    if (isCarryover) card.carryoverLeads += remaining;
    const iso = s.allottedDate.toISOString();
    if (!card.latestDateIso || iso > card.latestDateIso) {
      card.latestDateIso = iso;
    }
  }

  const callers = Array.from(callerMap.values()).sort((a, b) => {
    if (a.id === "pool") return 1;
    if (b.id === "pool") return -1;
    return b.remainingLeads - a.remainingLeads || a.fullName.localeCompare(b.fullName);
  });

  return (
    <>
      <PageHeader
        title="Call sheets"
        description="Track day-wise call sheets by sheet or by telecaller. Click any sheet to inspect its 4 summary charts and edit rows."
        actions={
          <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-1.5">
            {dateTabs.map((tab) => (
              <Link
                key={tab.key}
                href={tab.href}
                className={cn(
                  "rounded-lg px-3 py-2 text-center text-xs font-semibold transition-colors sm:py-1.5",
                  activeKey === tab.key
                    ? "bg-ink text-white"
                    : "text-muted hover:bg-bg hover:text-ink",
                )}
              >
                {tab.label}
              </Link>
            ))}
            {activeKey !== "all" && activeKey !== "today" && activeKey !== "yesterday" ? (
              <span className="col-span-3 rounded-lg bg-accent-soft px-2.5 py-1.5 text-center text-xs font-semibold text-accent-ink sm:col-span-1">
                {activeKey}
              </span>
            ) : null}
          </div>
        }
      />
      <ActiveProjectBar projectName={activeProject?.name ?? null} />
      <ManagerCallSheetsView
        rows={managerRows}
        callers={callers}
        showExport={showExport}
        initialView={initialView}
        initialCallerId={callerId ?? null}
        activeDateKey={activeKey}
      />
    </>
  );
}
