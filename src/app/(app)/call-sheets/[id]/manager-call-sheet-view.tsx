"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Pencil,
  Phone,
  Search,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EntityDrawer } from "@/components/patterns/entity-drawer";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  LeadTransfer,
  type TransferCallerOption,
  type TransferProjectOption,
} from "@/components/leads/lead-transfer";
import { ProjectBriefDrawer } from "@/components/projects/project-brief-drawer";
import { DISPOSITIONS, getDisposition } from "@/lib/dispositions";
import type { DuplicateContactInfo } from "@/lib/duplicate-leads";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ProjectBriefData } from "@/lib/project-brief";
import { cn } from "@/lib/utils";

export type ManagerSheetItem = {
  id: string;
  status: string;
  disposition: string | null;
  notes: string | null;
  leadId: string;
  contactId: string;
  contactName: string;
  phone: string;
  stage: string;
  callStatus: string;
  attemptCount: number;
  intentTag: string | null;
  source: string | null;
  leadNotes: string | null;
  preferredUnit: string | null;
  budgetMax: number | null;
  nextFollowUpAt: string | null;
};

const STAGES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SITE_VISIT",
  "NEGOTIATION",
  "TOKEN",
  "BOOKED",
  "LOST",
] as const;

const INTENT_TAGS = [
  { value: "", label: "None" },
  { value: "POSSIBLE_BUYER", label: "Possible buyer" },
  { value: "HOT", label: "Hot" },
  { value: "WARM", label: "Warm" },
  { value: "COLD", label: "Cold" },
] as const;

const SHEET_STATUSES = [
  { value: "PENDING", label: "Pending" },
  { value: "OPEN", label: "Open / Retry" },
  { value: "DONE", label: "Done" },
  { value: "SKIPPED", label: "Skipped" },
] as const;

function toDateTimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MiniTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: readonly { name?: string; value?: number; payload?: { name?: string } }[];
}) {
  if (!active || !payload?.length) return null;
  const first = payload[0];
  const label = first?.payload?.name || first?.name || "Count";
  return (
    <div className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-[11px] shadow-md">
      <span className="font-medium text-muted">{label}: </span>
      <span className="font-semibold tabular-nums text-ink">{first?.value ?? 0}</span>
    </div>
  );
}

export function ManagerCallSheetView({
  sheetId,
  sheetAssignedToId,
  allottedDate,
  isCarryover,
  projectBrief,
  projects,
  callers,
  duplicateCallers,
  renderedAtMs,
  items: initialItems,
}: {
  sheetId: string;
  sheetAssignedToId: string | null;
  allottedDate: string;
  isCarryover: boolean;
  projectBrief: ProjectBriefData;
  projects: TransferProjectOption[];
  callers: TransferCallerOption[];
  duplicateCallers: Record<string, DuplicateContactInfo>;
  renderedAtMs: number;
  items: ManagerSheetItem[];
}) {
  const router = useRouter();
  const [editsById, setEditsById] = useState<Record<string, Partial<ManagerSheetItem>>>({});
  const [filter, setFilter] = useState<"all" | "PENDING" | "OPEN" | "DONE" | "SKIPPED">("all");
  const [search, setSearch] = useState("");
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [briefOpen, setBriefOpen] = useState(false);

  // Edit drawer state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState("PENDING");
  const [editDisposition, setEditDisposition] = useState("");
  const [editStage, setEditStage] = useState("NEW");
  const [editIntentTag, setEditIntentTag] = useState("");
  const [editPreferredUnit, setEditPreferredUnit] = useState("");
  const [editBudgetMax, setEditBudgetMax] = useState("");
  const [editFollowUpMode, setEditFollowUpMode] = useState<
    "keep" | "2h" | "tomorrow" | "3d" | "custom" | "none"
  >("keep");
  const [editCustomFollowUp, setEditCustomFollowUp] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [showTransferInDrawer, setShowTransferInDrawer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const items = useMemo(
    () =>
      initialItems.map((row) =>
        editsById[row.id] ? { ...row, ...editsById[row.id] } : row,
      ),
    [initialItems, editsById],
  );

  const editingItem = useMemo(
    () => items.find((i) => i.id === editingItemId) ?? null,
    [items, editingItemId],
  );

  function openEditDrawer(row: ManagerSheetItem) {
    setEditingItemId(row.id);
    setEditStatus(row.status);
    setEditDisposition(row.disposition ?? "");
    setEditStage(row.stage);
    setEditIntentTag(row.intentTag ?? "");
    setEditPreferredUnit(row.preferredUnit ?? "");
    setEditBudgetMax(row.budgetMax != null ? String(row.budgetMax) : "");
    setEditFollowUpMode(row.nextFollowUpAt ? "custom" : "keep");
    setEditCustomFollowUp(toDateTimeLocal(row.nextFollowUpAt));
    setEditNotes(row.notes ?? row.leadNotes ?? "");
    setShowTransferInDrawer(false);
    setEditError(null);
  }

  function closeEditDrawer() {
    setEditingItemId(null);
    setEditError(null);
  }

  // Computed metrics for the 4 top dashboard cards + charts
  const analytics = useMemo(() => {
    const total = items.length;
    const pending = items.filter((i) => i.status === "PENDING").length;
    const open = items.filter((i) => i.status === "OPEN").length;
    const done = items.filter((i) => i.status === "DONE").length;
    const skipped = items.filter((i) => i.status === "SKIPPED").length;
    const closed = done + skipped;
    const pct = total > 0 ? Math.round((closed / total) * 100) : 0;

    const statusPie = [
      { name: "Done", value: done, fill: "#0f766e" },
      { name: "Open / Retry", value: open, fill: "#d97706" },
      { name: "Pending", value: pending, fill: "#1d4ed8" },
      { name: "Skipped", value: skipped, fill: "#94a3b8" },
    ].filter((s) => s.value > 0);

    // Chart 2: Outcomes / Dispositions
    const positiveOutcomes = new Set(["INTERESTED", "POSSIBLE_BUYER", "SITE_VISIT", "BROCHURE_SENT"]);
    const callbackOutcomes = new Set(["CALLBACK", "LANGUAGE_BARRIER"]);
    const retryOutcomes = new Set(["NO_ANSWER", "BUSY", "SWITCHED_OFF"]);
    const closedNegative = new Set(["NOT_INTERESTED", "ALREADY_PURCHASED", "WRONG_NUMBER", "DND"]);

    let interestedCnt = 0;
    let callbackCnt = 0;
    let retryCnt = 0;
    let closedNegCnt = 0;
    let loggedCount = 0;

    for (const item of items) {
      if (item.disposition && item.disposition !== "NOT_CALLED") {
        loggedCount += 1;
        if (positiveOutcomes.has(item.disposition)) interestedCnt += 1;
        else if (callbackOutcomes.has(item.disposition)) callbackCnt += 1;
        else if (retryOutcomes.has(item.disposition)) retryCnt += 1;
        else if (closedNegative.has(item.disposition)) closedNegCnt += 1;
      }
    }

    const outcomeBars = [
      { name: "Hot/Int", value: interestedCnt, fill: "#0f766e" },
      { name: "Callback", value: callbackCnt, fill: "#1d4ed8" },
      { name: "Retry", value: retryCnt, fill: "#d97706" },
      { name: "Closed", value: closedNegCnt, fill: "#64748b" },
    ];

    // Chart 3: Pipeline Stages & Intent
    const stageCounts = {
      new: 0,
      contacted: 0,
      qualified: 0,
      visitOrNeg: 0,
      lost: 0,
    };
    let possibleBuyers = 0;
    for (const item of items) {
      if (item.intentTag === "POSSIBLE_BUYER" || item.disposition === "POSSIBLE_BUYER") {
        possibleBuyers += 1;
      }
      if (item.stage === "NEW") stageCounts.new += 1;
      else if (item.stage === "CONTACTED") stageCounts.contacted += 1;
      else if (item.stage === "QUALIFIED") stageCounts.qualified += 1;
      else if (["SITE_VISIT", "NEGOTIATION", "TOKEN", "BOOKED"].includes(item.stage)) {
        stageCounts.visitOrNeg += 1;
      } else if (item.stage === "LOST") {
        stageCounts.lost += 1;
      }
    }
    const qualifiedPlus = stageCounts.qualified + stageCounts.visitOrNeg;
    const stageBars = [
      { name: "New", value: stageCounts.new, fill: "#94a3b8" },
      { name: "Contact", value: stageCounts.contacted, fill: "#1d4ed8" },
      { name: "Qualif", value: stageCounts.qualified, fill: "#0f766e" },
      { name: "Visit+", value: stageCounts.visitOrNeg, fill: "#7c3aed" },
      { name: "Lost", value: stageCounts.lost, fill: "#be123c" },
    ];

    // Chart 4: Follow-ups & Alerts
    let scheduled = 0;
    let overdue = 0;
    let duplicates = 0;
    let untouched = 0;
    for (const item of items) {
      if (item.nextFollowUpAt) {
        scheduled += 1;
        if (new Date(item.nextFollowUpAt).getTime() < renderedAtMs && item.status !== "DONE" && item.status !== "SKIPPED") {
          overdue += 1;
        }
      }
      if (duplicateCallers[item.contactId]?.isDuplicate) duplicates += 1;
      if (item.attemptCount === 0) untouched += 1;
    }
    const alertBars = [
      { name: "Follow-up", value: scheduled, fill: "#1d4ed8" },
      { name: "Overdue", value: overdue, fill: "#be123c" },
      { name: "Duplicate", value: duplicates, fill: "#d97706" },
      { name: "0 Tries", value: untouched, fill: "#64748b" },
    ];

    return {
      total,
      pending,
      open,
      done,
      skipped,
      closed,
      pct,
      statusPie,
      loggedCount,
      interestedCnt,
      outcomeBars,
      qualifiedPlus,
      possibleBuyers,
      stageBars,
      scheduled,
      overdue,
      duplicates,
      untouched,
      alertBars,
    };
  }, [items, duplicateCallers, renderedAtMs]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!q) return true;
      const dispLabel = item.disposition ? getDisposition(item.disposition)?.label ?? "" : "";
      return (
        item.contactName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.stage.toLowerCase().includes(q) ||
        dispLabel.toLowerCase().includes(q) ||
        (item.preferredUnit ?? "").toLowerCase().includes(q) ||
        (item.notes ?? item.leadNotes ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, filter, search]);

  function resolveFollowUpPayload(): string | null | undefined {
    if (editFollowUpMode === "keep") return undefined;
    if (editFollowUpMode === "none") return "none";
    if (editFollowUpMode === "2h") {
      return new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    }
    if (editFollowUpMode === "tomorrow") {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(11, 0, 0, 0);
      return d.toISOString();
    }
    if (editFollowUpMode === "3d") {
      const d = new Date();
      d.setDate(d.getDate() + 3);
      d.setHours(11, 0, 0, 0);
      return d.toISOString();
    }
    if (editFollowUpMode === "custom") {
      if (!editCustomFollowUp) return "none";
      const parsed = new Date(editCustomFollowUp);
      return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
    }
    return undefined;
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    setEditError(null);

    const followUpPayload = resolveFollowUpPayload();
    const parsedBudget =
      editBudgetMax.trim() === ""
        ? null
        : Number.isFinite(Number(editBudgetMax))
          ? Math.max(0, Math.round(Number(editBudgetMax)))
          : editingItem.budgetMax;

    const res = await fetch(`/api/call-sheets/${sheetId}/items/${editingItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "EDIT",
        status: editStatus,
        disposition: editDisposition || null,
        stage: editStage,
        intentTag: editIntentTag || null,
        preferredUnit: editPreferredUnit.trim() || null,
        budgetMax: parsedBudget,
        notes: editNotes.trim() || null,
        ...(followUpPayload !== undefined ? { nextFollowUpAt: followUpPayload } : {}),
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      lead?: {
        nextFollowUpAt?: string | null;
        callStatus?: string;
      };
    } | null;

    setSaving(false);
    if (!res.ok || !data?.ok) {
      setEditError(data?.error ?? "Could not save row changes.");
      return;
    }

    const updatedNextFollowUp =
      data.lead?.nextFollowUpAt !== undefined
        ? data.lead.nextFollowUpAt
        : followUpPayload === "none"
          ? null
          : followUpPayload ?? editingItem.nextFollowUpAt;

    setEditsById((prev) => ({
      ...prev,
      [editingItem.id]: {
        status: editStatus,
        disposition: editDisposition || null,
        stage: editStage,
        intentTag: editIntentTag || null,
        preferredUnit: editPreferredUnit.trim() || null,
        budgetMax: parsedBudget ?? null,
        notes: editNotes.trim() || null,
        leadNotes: editNotes.trim() || null,
        nextFollowUpAt: updatedNextFollowUp,
        callStatus: data.lead?.callStatus ?? editingItem.callStatus,
      },
    }));
    setToastMsg(`Updated ${editingItem.contactName}`);
    setTimeout(() => setToastMsg(null), 3000);
    closeEditDrawer();
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Top Bar: Day Info + Project Brief + Toast */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 font-medium text-ink">
            <CalendarClock className="h-3.5 w-3.5 text-accent" />
            Allotted: {formatDate(new Date(allottedDate))}
          </span>
          {isCarryover ? <Badge tone="warning">Carryover active</Badge> : null}
          {toastMsg ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-success-soft px-2.5 py-1 font-medium text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {toastMsg}
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setBriefOpen(true)}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Project brief &amp; PDFs ({projectBrief.assets.length})
        </Button>
      </div>

      {/* Top 4 Summary Dashboard Cards with Charts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {/* Card 1: Completion & Queue */}
        <section className="panel flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-muted">Completion &amp; Queue</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                {analytics.pct}%
              </p>
              <p className="text-[11px] text-muted">
                {analytics.closed} of {analytics.total} closed · {analytics.pending + analytics.open} remaining
              </p>
            </div>
            <Badge tone={analytics.pct >= 75 ? "success" : "accent"}>
              {analytics.done} done
            </Badge>
          </div>
          <div className="mt-3 h-[120px] w-full">
            {mounted && analytics.statusPie.length > 0 ? (
              <ResponsiveContainer width="100%" height={120}>
                <PieChart>
                  <Pie
                    data={analytics.statusPie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={30}
                    outerRadius={48}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {analytics.statusPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip content={<MiniTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl bg-bg/60 text-xs text-muted">
                {analytics.total === 0 ? "No leads in sheet" : "Loading chart…"}
              </div>
            )}
          </div>
        </section>

        {/* Card 2: Call Outcomes */}
        <section className="panel flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-muted">Call Outcomes</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                {analytics.loggedCount}
              </p>
              <p className="text-[11px] text-muted">
                {analytics.interestedCnt} interested / buyers · {analytics.total - analytics.loggedCount} unlogged
              </p>
            </div>
            <Badge tone="neutral">Dispositions</Badge>
          </div>
          <div className="mt-3 h-[120px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height={120}>
                <BarChart
                  data={analytics.outcomeBars}
                  margin={{ top: 6, right: 4, left: -24, bottom: 0 }}
                >
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<MiniTooltip />} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {analytics.outcomeBars.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-xl bg-bg/60" />
            )}
          </div>
        </section>

        {/* Card 3: Pipeline Stage & Buyers */}
        <section className="panel flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-muted">Pipeline &amp; Intent</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                {analytics.qualifiedPlus}
              </p>
              <p className="text-[11px] text-muted">
                Qualified+ stages · {analytics.possibleBuyers} possible buyers
              </p>
            </div>
            <Badge tone={analytics.possibleBuyers > 0 ? "success" : "neutral"}>
              {analytics.possibleBuyers} buyers
            </Badge>
          </div>
          <div className="mt-3 h-[120px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height={120}>
                <BarChart
                  data={analytics.stageBars}
                  margin={{ top: 6, right: 4, left: -24, bottom: 0 }}
                >
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<MiniTooltip />} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {analytics.stageBars.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-xl bg-bg/60" />
            )}
          </div>
        </section>

        {/* Card 4: Follow-ups & Alerts */}
        <section className="panel flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-muted">Follow-ups &amp; Alerts</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                {analytics.scheduled}
              </p>
              <p className="text-[11px] text-muted">
                {analytics.overdue} overdue · {analytics.duplicates} duplicate · {analytics.untouched} 0 tries
              </p>
            </div>
            {analytics.duplicates > 0 || analytics.overdue > 0 ? (
              <Badge tone="warning">
                {analytics.overdue + analytics.duplicates} alerts
              </Badge>
            ) : (
              <Badge tone="neutral">Clean</Badge>
            )}
          </div>
          <div className="mt-3 h-[120px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height={120}>
                <BarChart
                  data={analytics.alertBars}
                  margin={{ top: 6, right: 4, left: -24, bottom: 0 }}
                >
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<MiniTooltip />} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {analytics.alertBars.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-xl bg-bg/60" />
            )}
          </div>
        </section>
      </div>

      {/* Table Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1">
          {(
            [
              { id: "all", label: `All (${items.length})` },
              { id: "PENDING", label: `Pending (${analytics.pending})` },
              { id: "OPEN", label: `Retry (${analytics.open})` },
              { id: "DONE", label: `Done (${analytics.done})` },
              { id: "SKIPPED", label: `Skipped (${analytics.skipped})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                filter === tab.id
                  ? "bg-accent text-white shadow-sm"
                  : "text-muted hover:bg-bg hover:text-ink",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lead, phone, outcome, notes…"
            className="pl-9"
          />
        </div>
      </div>

      {/* Mobile Lead Cards (<768px) */}
      <div className="space-y-3 md:hidden">
        {filteredItems.length === 0 ? (
          <div className="panel px-4 py-10 text-center text-sm text-muted">
            {search ? "No rows match your search." : "No leads in this status filter."}
          </div>
        ) : (
          filteredItems.map((row) => {
            const dupInfo = duplicateCallers[row.contactId];
            const disp = row.disposition ? getDisposition(row.disposition) : null;
            const noteText = row.notes || row.leadNotes;
            const isOverdue =
              row.nextFollowUpAt != null &&
              new Date(row.nextFollowUpAt).getTime() < renderedAtMs &&
              row.status !== "DONE" &&
              row.status !== "SKIPPED";
            return (
              <div key={row.id} className="panel px-4 py-3.5 shadow-[var(--shadow-sm)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-ink">
                      {row.contactName}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs tabular-nums text-muted">
                      <Phone className="h-3 w-3 shrink-0" />
                      {row.phone}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={row.status} />
                    <button
                      type="button"
                      onClick={() => openEditDrawer(row)}
                      title="Edit row & lead"
                      aria-label={`Edit ${row.contactName}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft hover:border-accent hover:bg-accent-soft/50 hover:text-accent-ink"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {dupInfo?.isDuplicate ? (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">
                    <AlertTriangle className="h-3 w-3" />
                    Dup: {[...new Set(dupInfo.touches.map((t) => t.fullName))].join(", ")}
                  </div>
                ) : null}

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border/70 pt-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-muted">Stage &amp; Intent</dt>
                    <dd className="mt-0.5 flex flex-wrap gap-1">
                      <Badge tone="neutral">{row.stage.replace(/_/g, " ")}</Badge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">Last Outcome</dt>
                    <dd className="mt-0.5 font-medium text-ink">
                      {disp?.label ?? row.disposition?.replace(/_/g, " ") ?? "Not dialed"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">Follow-up</dt>
                    <dd className={cn("mt-0.5 tabular-nums", isOverdue ? "font-semibold text-danger" : "text-ink")}>
                      {formatDateTimeShort(row.nextFollowUpAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">Attempts</dt>
                    <dd className="mt-0.5 text-ink">{row.attemptCount}</dd>
                  </div>
                </dl>
                {noteText ? (
                  <p className="mt-2.5 line-clamp-2 border-t border-border/70 pt-2 text-xs text-muted">
                    {noteText}
                  </p>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Manager Sheet Table (Click Edit Tooltip Icon -> Open Drawer) */}
      <div className="panel-flush hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-bg/40">
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Lead</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Phone</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Row Status</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Stage &amp; Intent</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Last Outcome</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Follow-up</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Notes</th>
                <th className="px-4 py-3 text-right text-[12px] font-medium text-muted">Edit</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-muted">
                    {search
                      ? "No rows match your search."
                      : "No leads in this status filter."}
                  </td>
                </tr>
              ) : (
                filteredItems.map((row) => {
                  const dupInfo = duplicateCallers[row.contactId];
                  const disp = row.disposition ? getDisposition(row.disposition) : null;
                  const noteText = row.notes || row.leadNotes;
                  const isOverdue =
                    row.nextFollowUpAt != null &&
                    new Date(row.nextFollowUpAt).getTime() < renderedAtMs &&
                    row.status !== "DONE" &&
                    row.status !== "SKIPPED";

                  return (
                    <tr
                      key={row.id}
                      className="data-row border-b border-border/80 last:border-0 transition-colors hover:bg-bg/40"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-ink">{row.contactName}</div>
                        <div className="mt-0.5 text-[11px] text-muted">
                          {[
                            row.source,
                            row.preferredUnit,
                            row.budgetMax ? formatCurrency(row.budgetMax) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                        {dupInfo?.isDuplicate ? (
                          <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">
                            <AlertTriangle className="h-3 w-3" />
                            Dup:{" "}
                            {[...new Set(dupInfo.touches.map((t) => t.fullName))].join(", ")}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 align-top tabular-nums text-xs text-ink">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-muted" />
                          {row.phone}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone="neutral">{row.stage.replace(/_/g, " ")}</Badge>
                          {row.intentTag ? (
                            <Badge tone={row.intentTag === "POSSIBLE_BUYER" || row.intentTag === "HOT" ? "success" : "accent"}>
                              {row.intentTag.replace(/_/g, " ")}
                            </Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <p className="font-medium text-ink">
                          {disp?.label ?? row.disposition?.replace(/_/g, " ") ?? "Not dialed"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {row.attemptCount} attempt{row.attemptCount === 1 ? "" : "s"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs tabular-nums">
                        <span className={cn(isOverdue ? "font-semibold text-danger" : "text-muted")}>
                          {formatDateTimeShort(row.nextFollowUpAt)}
                        </span>
                        {isOverdue ? (
                          <span className="mt-0.5 block text-[10px] font-semibold text-danger">
                            Overdue
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[220px] px-4 py-3.5 align-top text-xs text-muted">
                        <p className="line-clamp-2">{noteText || "—"}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="group/edit relative inline-flex">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(row)}
                            title="Edit row & lead"
                            aria-label={`Edit ${row.contactName}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft transition-colors hover:border-accent hover:bg-accent-soft/50 hover:text-accent-ink focus:outline-none focus:ring-2 focus:ring-accent"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <span
                            role="tooltip"
                            className="pointer-events-none absolute -top-8 right-0 z-20 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover/edit:opacity-100 group-focus-within/edit:opacity-100"
                          >
                            Edit
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Row & Lead Slide-over Drawer */}
      <EntityDrawer
        open={Boolean(editingItem)}
        onClose={closeEditDrawer}
        title={editingItem?.contactName ?? "Edit row"}
        subtitle={
          editingItem
            ? `${editingItem.phone} · ${projectBrief.name}`
            : undefined
        }
        footer={
          <div className="flex items-center justify-between gap-2">
            {editingItem ? (
              <Link
                href={`/leads/${editingItem.leadId}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
              >
                Full lead <ExternalLink className="h-3 w-3" />
              </Link>
            ) : <span />}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={closeEditDrawer}>
                Cancel
              </Button>
              <Button type="submit" form="manager-row-edit-form" size="sm" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        }
      >
        {editingItem ? (
          <div className="space-y-5">
            {duplicateCallers[editingItem.contactId]?.isDuplicate ? (
              <div className="rounded-xl border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
                <p className="font-semibold">Duplicate lead warning</p>
                <p className="mt-0.5">
                  Also active with{" "}
                  {duplicateCallers[editingItem.contactId].touches
                    .map((t) => `${t.fullName} (${t.projectName})`)
                    .join(", ")}
                </p>
              </div>
            ) : null}

            <form id="manager-row-edit-form" onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Row Status</span>
                  <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                    {SHEET_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Call Outcome</span>
                  <Select
                    value={editDisposition}
                    onChange={(e) => setEditDisposition(e.target.value)}
                  >
                    <option value="">— Not set —</option>
                    {DISPOSITIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Pipeline Stage</span>
                  <Select value={editStage} onChange={(e) => setEditStage(e.target.value)}>
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Intent Tag</span>
                  <Select
                    value={editIntentTag}
                    onChange={(e) => setEditIntentTag(e.target.value)}
                  >
                    {INTENT_TAGS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Preferred Unit</span>
                  <Input
                    value={editPreferredUnit}
                    onChange={(e) => setEditPreferredUnit(e.target.value)}
                    placeholder="e.g. 3 BHK"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Max Budget (₹)</span>
                  <Input
                    type="number"
                    min={0}
                    value={editBudgetMax}
                    onChange={(e) => setEditBudgetMax(e.target.value)}
                    placeholder="8500000"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Next Follow-up</span>
                  <Select
                    value={editFollowUpMode}
                    onChange={(e) =>
                      setEditFollowUpMode(
                        e.target.value as "keep" | "2h" | "tomorrow" | "3d" | "custom" | "none",
                      )
                    }
                  >
                    <option value="keep">
                      Keep existing ({formatDateTimeShort(editingItem.nextFollowUpAt)})
                    </option>
                    <option value="2h">In 2 hours</option>
                    <option value="tomorrow">Tomorrow 11:00 AM</option>
                    <option value="3d">In 3 days</option>
                    <option value="custom">Pick custom date &amp; time…</option>
                    <option value="none">Clear follow-up</option>
                  </Select>
                </label>
                {editFollowUpMode === "custom" ? (
                  <Input
                    type="datetime-local"
                    value={editCustomFollowUp}
                    onChange={(e) => setEditCustomFollowUp(e.target.value)}
                  />
                ) : null}
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted">Notes</span>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Call feedback, budget notes, callback instructions…"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </label>

              {editError ? (
                <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
                  {editError}
                </p>
              ) : null}
            </form>

            {/* Reassign / Transfer Section */}
            <div className="border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setShowTransferInDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink hover:underline"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                {showTransferInDrawer ? "Hide transfer options" : "Transfer / reassign to another caller"}
              </button>
              {showTransferInDrawer ? (
                <div className="mt-3 rounded-xl border border-border bg-bg/50 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Users className="h-3.5 w-3.5" />
                    Move lead to another project or caller
                  </div>
                  <LeadTransfer
                    leadId={editingItem.leadId}
                    currentProjectId={projectBrief.id}
                    currentAssigneeId={sheetAssignedToId}
                    projects={projects}
                    callers={callers}
                    sourceCallSheetItemId={editingItem.id}
                    onTransferred={() => {
                      setEditsById((prev) => ({
                        ...prev,
                        [editingItem.id]: {
                          ...(prev[editingItem.id] ?? {}),
                          status: "SKIPPED",
                        },
                      }));
                      closeEditDrawer();
                      router.refresh();
                    }}
                    onCancel={() => setShowTransferInDrawer(false)}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </EntityDrawer>

      <ProjectBriefDrawer
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        project={projectBrief}
        lead={null}
      />
    </div>
  );
}
