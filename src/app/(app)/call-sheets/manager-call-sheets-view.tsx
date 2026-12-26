"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  LayoutGrid,
  List,
  PhoneCall,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { InteractiveDataTable, type Column } from "@/components/patterns/data-table-client";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type CallSheetListRow = {
  id: string;
  name: string;
  project: string;
  assignedToId: string | null;
  assignee: string;
  allottedDateIso: string;
  dayKey: string;
  dayLabel: string;
  total: number;
  closed: number;
  pending: number;
  open: number;
  done: number;
  skipped: number;
  isCarryover: boolean;
  isToday: boolean;
  status: string;
  updatedAtIso: string;
};

export type CallerSummaryCard = {
  id: string;
  fullName: string;
  email: string;
  roleLabel: string;
  callsToday: number;
  sheetCount: number;
  assignedTodayCount: number;
  totalLeads: number;
  closedLeads: number;
  remainingLeads: number;
  carryoverLeads: number;
  latestDateIso: string | null;
};

export function ManagerCallSheetsView({
  rows,
  callers,
  showExport,
  initialView,
  initialCallerId,
  activeDateKey,
}: {
  rows: CallSheetListRow[];
  callers: CallerSummaryCard[];
  showExport: boolean;
  initialView: "list" | "grid";
  initialCallerId: string | null;
  activeDateKey: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<"list" | "grid">(
    initialCallerId ? "grid" : initialView,
  );
  const [selectedCallerId, setSelectedCallerId] = useState<string | null>(
    initialCallerId,
  );
  const [query, setQuery] = useState("");

  function syncUrl(nextView: "list" | "grid", nextCallerId: string | null) {
    const params = new URLSearchParams();
    if (activeDateKey && activeDateKey !== "all") params.set("date", activeDateKey);
    params.set("view", nextView);
    if (nextCallerId) params.set("callerId", nextCallerId);
    router.replace(`/call-sheets?${params.toString()}`, { scroll: false });
  }

  function handleViewChange(nextView: "list" | "grid") {
    setView(nextView);
    if (nextView === "list") {
      setSelectedCallerId(null);
      syncUrl("list", null);
    } else {
      syncUrl("grid", selectedCallerId);
    }
  }

  function handleSelectCaller(callerId: string) {
    setView("grid");
    setSelectedCallerId(callerId);
    setQuery("");
    syncUrl("grid", callerId);
  }

  function handleBackToCallers() {
    setSelectedCallerId(null);
    setQuery("");
    syncUrl("grid", null);
  }

  const q = query.trim().toLowerCase();

  const selectedCaller = useMemo(
    () => (selectedCallerId ? callers.find((c) => c.id === selectedCallerId) ?? null : null),
    [callers, selectedCallerId],
  );

  const filteredListRows = useMemo(() => {
    let base = rows;
    if (selectedCallerId) {
      base =
        selectedCallerId === "pool"
          ? rows.filter((r) => !r.assignedToId)
          : rows.filter((r) => r.assignedToId === selectedCallerId);
    }
    if (!q) return base;
    return base.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.project.toLowerCase().includes(q) ||
        r.assignee.toLowerCase().includes(q) ||
        r.dayLabel.toLowerCase().includes(q),
    );
  }, [rows, selectedCallerId, q]);

  const filteredCallers = useMemo(() => {
    if (!q) return callers;
    return callers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.roleLabel.toLowerCase().includes(q),
    );
  }, [callers, q]);

  const columns: Column<CallSheetListRow>[] = [
    {
      key: "name",
      header: "Sheet",
      render: (r) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-accent-ink">{r.name}</span>
          {r.isToday ? <Badge tone="accent">Today</Badge> : null}
          {r.isCarryover ? <Badge tone="warning">Carryover</Badge> : null}
        </div>
      ),
    },
    { key: "project", header: "Project", render: (r) => r.project },
    {
      key: "assignee",
      header: "Assigned to",
      render: (r) =>
        r.assignedToId ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <UserCheck className="h-3.5 w-3.5 text-accent" />
            {r.assignee}
          </span>
        ) : (
          <Badge tone="neutral">Unassigned pool</Badge>
        ),
    },
    {
      key: "allottedDate",
      header: "Allotted Date",
      render: (r) => (
        <span className="tabular-nums text-muted">
          {formatDate(new Date(r.allottedDateIso))}
        </span>
      ),
    },
    {
      key: "progress",
      header: "Progress",
      render: (r) => (
        <span className="text-xs font-medium tabular-nums text-ink">
          {r.closed} / {r.total}
          {r.total > 0 ? (
            <span className="ml-1.5 text-muted">
              ({Math.round((r.closed / r.total) * 100)}%)
            </span>
          ) : null}
        </span>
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
      key: "updated",
      header: "Updated",
      render: (r) => formatDate(new Date(r.updatedAtIso)),
    },
    ...(showExport
      ? [
          {
            key: "export",
            header: "Export",
            render: (r: CallSheetListRow) => (
              <span
                className="flex items-center gap-2 text-xs font-medium"
                onClick={(e) => e.stopPropagation()}
              >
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
        ]
      : []),
  ];

  // Columns used for a caller's day-wise sheet table (puts Allotted Date first for day-wise scan)
  const dayWiseColumns: Column<CallSheetListRow>[] = [
    {
      key: "day",
      header: "Day / Date",
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium tabular-nums text-ink">
            {formatDate(new Date(r.allottedDateIso))}
          </span>
          {r.isToday ? <Badge tone="accent">Today</Badge> : null}
          {r.isCarryover ? <Badge tone="warning">Carryover</Badge> : null}
        </div>
      ),
    },
    ...columns.filter((c) => c.key !== "allottedDate"),
  ];

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Grid/List View Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {view === "grid" && selectedCaller ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleBackToCallers}
              className="h-10 shrink-0 sm:h-9"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All callers
            </Button>
          ) : null}
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                view === "grid" && !selectedCaller
                  ? "Search caller name or email…"
                  : "Search sheet, project, or assignee…"
              }
              className="pl-9"
            />
          </div>
        </div>

        <div
          role="group"
          aria-label="Call sheets view mode"
          className="grid w-full grid-cols-2 gap-1 rounded-xl border border-border bg-surface p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:inline-flex sm:w-auto sm:items-center"
        >
          <button
            type="button"
            onClick={() => handleViewChange("list")}
            aria-pressed={view === "list"}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:py-1.5",
              view === "list"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:bg-bg hover:text-ink",
            )}
          >
            <List className="h-3.5 w-3.5" />
            List view
          </button>
          <button
            type="button"
            onClick={() => handleViewChange("grid")}
            aria-pressed={view === "grid"}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:py-1.5",
              view === "grid"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:bg-bg hover:text-ink",
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid view
          </button>
        </div>
      </div>

      {/* Mode 1: List View */}
      {view === "list" ? (
        <InteractiveDataTable
          columns={columns}
          rows={filteredListRows}
          onRowClick={(row) => router.push(`/call-sheets/${row.id}`)}
          emptyTitle="No call sheets found"
          emptyDescription={
            q
              ? "No call sheets match your search."
              : "No call sheets allotted for this filter. Use Assign work to create or upload one."
          }
        />
      ) : selectedCaller ? (
        /* Mode 2B: Caller Selected -> Day-Wise Sheet Table */
        <div className="space-y-4">
          <div className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-ink">
                    {selectedCaller.fullName}
                  </h2>
                  <Badge tone="neutral">{selectedCaller.roleLabel}</Badge>
                  {selectedCaller.carryoverLeads > 0 ? (
                    <Badge tone="warning">
                      {selectedCaller.carryoverLeads} carryover pending
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-muted">
                  Day-wise call sheets · click any row to inspect the 4 summary charts & edit leads
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="block text-muted">Sheets</span>
                <span className="font-semibold tabular-nums text-ink">
                  {selectedCaller.sheetCount}
                </span>
              </div>
              <div>
                <span className="block text-muted">Assigned today</span>
                <span className="font-semibold tabular-nums text-ink">
                  {selectedCaller.assignedTodayCount}
                </span>
              </div>
              <div>
                <span className="block text-muted">Closed / Total</span>
                <span className="font-semibold tabular-nums text-ink">
                  {selectedCaller.closedLeads} / {selectedCaller.totalLeads}
                </span>
              </div>
              <div>
                <span className="block text-muted">Remaining</span>
                <span className="font-semibold tabular-nums text-warning">
                  {selectedCaller.remainingLeads}
                </span>
              </div>
              <div>
                <span className="block text-muted">Calls today</span>
                <span className="font-semibold tabular-nums text-accent-ink">
                  {selectedCaller.callsToday}
                </span>
              </div>
            </div>
          </div>

          <InteractiveDataTable
            columns={dayWiseColumns}
            rows={filteredListRows}
            onRowClick={(row) => router.push(`/call-sheets/${row.id}`)}
            emptyTitle="No day-wise call sheets for this caller"
            emptyDescription="Switch date filter to All or assign a sheet from Assign work."
          />
        </div>
      ) : (
        /* Mode 2A: Grid View -> Caller Cards */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCallers.length === 0 ? (
            <div className="panel col-span-full p-8 text-center text-sm text-muted">
              No callers match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredCallers.map((caller) => {
              const pct =
                caller.totalLeads > 0
                  ? Math.round((caller.closedLeads / caller.totalLeads) * 100)
                  : 0;
              return (
                <button
                  key={caller.id}
                  type="button"
                  onClick={() => handleSelectCaller(caller.id)}
                  className="panel group flex flex-col justify-between p-5 text-left transition-all hover:border-accent/50 hover:shadow-[0_10px_28px_rgba(37,99,235,0.09)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-ink group-hover:text-accent">
                          {caller.fullName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {caller.email || caller.roleLabel}
                        </p>
                      </div>
                      <Badge tone={caller.sheetCount > 0 ? "accent" : "neutral"}>
                        {caller.sheetCount} sheet{caller.sheetCount === 1 ? "" : "s"}
                      </Badge>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-border/80 bg-bg/50 px-3 py-2">
                        <span className="text-[11px] text-muted">Assigned today</span>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                          {caller.assignedTodayCount}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/80 bg-bg/50 px-3 py-2">
                        <span className="text-[11px] text-muted">Remaining</span>
                        <p
                          className={cn(
                            "mt-0.5 text-sm font-semibold tabular-nums",
                            caller.remainingLeads > 0 ? "text-warning" : "text-ink",
                          )}
                        >
                          {caller.remainingLeads}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/80 bg-bg/50 px-3 py-2">
                        <span className="text-[11px] text-muted">Closed / Total</span>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                          {caller.closedLeads} / {caller.totalLeads}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/80 bg-bg/50 px-3 py-2">
                        <span className="flex items-center gap-1 text-[11px] text-muted">
                          <PhoneCall className="h-3 w-3" /> Calls today
                        </span>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-accent-ink">
                          {caller.callsToday}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-border/70 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">Completion</span>
                      <span className="font-semibold tabular-nums text-ink">{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-bg">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-muted">
                        <CalendarDays className="h-3 w-3" />
                        {caller.latestDateIso
                          ? `Latest: ${formatDate(new Date(caller.latestDateIso))}`
                          : "No sheets yet"}
                      </span>
                      {caller.carryoverLeads > 0 ? (
                        <Badge tone="warning">{caller.carryoverLeads} carryover</Badge>
                      ) : (
                        <span className="font-medium text-accent-ink group-hover:underline">
                          View sheets →
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
