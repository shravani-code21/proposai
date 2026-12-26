"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  MessageCircle,
  Phone,
  PhoneMissed,
  PhoneOff,
  Search,
  SkipForward,
  Star,
  ThumbsDown,
  ThumbsUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/patterns/status-badge";
import {
  LeadTransfer,
  type TransferCallerOption,
  type TransferProjectOption,
} from "@/components/leads/lead-transfer";
import { DISPOSITIONS, getDisposition, type DispositionValue } from "@/lib/dispositions";
import type { DuplicateContactInfo } from "@/lib/duplicate-leads";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { maskPhone } from "@/lib/rbac";
import { ProjectBriefDrawer } from "@/components/projects/project-brief-drawer";
import type { ProjectBriefData } from "@/lib/project-brief-types";

export type WorkItem = {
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
};

const QUICK: {
  value: DispositionValue;
  label: string;
  icon: typeof PhoneMissed;
  iconBg: string;
  selectedStyle: string;
}[] = [
  {
    value: "NO_ANSWER",
    label: "No answer",
    icon: PhoneMissed,
    iconBg: "bg-warning-bg text-warning",
    selectedStyle: "border-warning bg-warning-bg/70 text-ink ring-2 ring-warning/35",
  },
  {
    value: "BUSY",
    label: "Busy",
    icon: PhoneOff,
    iconBg: "bg-bg text-ink-soft",
    selectedStyle: "border-ink/40 bg-bg text-ink ring-2 ring-ink/15",
  },
  {
    value: "CALLBACK",
    label: "Call back",
    icon: Phone,
    iconBg: "bg-info-bg text-info",
    selectedStyle: "border-info bg-info-bg/70 text-ink ring-2 ring-info/35",
  },
  {
    value: "INTERESTED",
    label: "Interested",
    icon: ThumbsUp,
    iconBg: "bg-success-bg text-success",
    selectedStyle: "border-success bg-success-bg/70 text-ink ring-2 ring-success/35",
  },
  {
    value: "POSSIBLE_BUYER",
    label: "Possible buyer",
    icon: Star,
    iconBg: "bg-accent-soft text-accent-ink",
    selectedStyle: "border-accent bg-accent-soft/80 text-accent-ink ring-2 ring-accent/35",
  },
  {
    value: "NOT_INTERESTED",
    label: "Not interested",
    icon: ThumbsDown,
    iconBg: "bg-danger-bg text-danger",
    selectedStyle: "border-danger bg-danger-bg/70 text-ink ring-2 ring-danger/35",
  },
];

const QUICK_NOTES = [
  "Asked for brochure",
  "Asked for floor plan",
  "Will visit this weekend",
  "Busy, call later",
];

const FOLLOW_UP_OPTIONS = [
  { value: "2h", label: "In 2 hours", ms: 2 * 60 * 60 * 1000 },
  { value: "tomorrow", label: "Tomorrow 11am", ms: null as number | null },
  { value: "2d", label: "In 2 days", ms: 2 * 24 * 60 * 60 * 1000 },
  { value: "custom", label: "Custom date & time", ms: null as number | null },
  { value: "none", label: "No follow-up", ms: 0 },
];

const SOURCE_LABELS: Record<string, string> = {
  PORTAL_99ACRES: "99acres",
  PORTAL_MAGICBRICKS: "MagicBricks",
  PORTAL_HOUSING: "Housing.com",
  PORTAL_COMMONFLOOR: "CommonFloor",
  META_ADS: "Meta Ads",
  GOOGLE_ADS: "Google Ads",
  WALK_IN: "Walk-in",
  REFERRAL: "Referral",
  CHANNEL_PARTNER: "Channel Partner",
  CALL_SHEET_UPLOAD: "Uploaded sheet",
};

function formatSource(source: string | null): string | null {
  if (!source) return null;
  if (SOURCE_LABELS[source]) return SOURCE_LABELS[source];
  return source
    .replace(/^PORTAL_/, "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatUnit(unit: string | null): string | null {
  if (!unit) return null;
  const trimmed = unit.trim();
  if (!trimmed) return null;
  if (/^\d+\s*bhk$/i.test(trimmed)) {
    return trimmed.toUpperCase().replace(/^(\d+)\s*BHK$/, "$1 BHK");
  }
  if (/^[A-Z_]+$/.test(trimmed)) {
    return trimmed
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return trimmed;
}

function formatTries(count: number): string {
  if (count <= 0) return "Not dialed yet";
  return count === 1 ? "1 try" : `${count} tries`;
}

function formatDisplayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

function buildTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return `tel:${cleaned || phone}`;
}

function queueStatusBadge(status: string, attemptCount: number) {
  if (status === "PENDING") {
    return attemptCount > 0 ? (
      <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning">
        Retry
      </span>
    ) : (
      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-ink">
        To call
      </span>
    );
  }
  if (status === "OPEN") {
    return (
      <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning">
        Callback
      </span>
    );
  }
  if (status === "DONE") {
    return (
      <span className="rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-semibold text-success">
        Done
      </span>
    );
  }
  return (
    <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-semibold text-muted">
      Skipped
    </span>
  );
}

function tomorrowEleven(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0);
  return d;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function followUpIso(key: string, customValue?: string): string | null {
  if (key === "custom") {
    if (!customValue) return null;
    const dt = new Date(customValue);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }
  const opt = FOLLOW_UP_OPTIONS.find((o) => o.value === key);
  if (!opt || opt.value === "none") return null;
  if (opt.value === "tomorrow") return tomorrowEleven().toISOString();
  if (opt.ms) return new Date(Date.now() + opt.ms).toISOString();
  return null;
}

export function CallSheetWorkbench({
  sheetId,
  sheetAssignedToId,
  currentUserId,
  isCaller = false,
  allottedDate,
  isCarryover,
  projectBrief,
  projects,
  callers,
  duplicateCallers,
  items,
  canSeePhone,
  defaultFollowUp = "2h",
}: {
  sheetId: string;
  sheetAssignedToId: string | null;
  currentUserId: string;
  isCaller?: boolean;
  allottedDate: string;
  isCarryover: boolean;
  projectBrief: ProjectBriefData;
  projects: TransferProjectOption[];
  callers: TransferCallerOption[];
  duplicateCallers: Record<string, DuplicateContactInfo>;
  items: WorkItem[];
  canSeePhone: boolean;
  defaultFollowUp?: string;
}) {
  const router = useRouter();
  const queue = useMemo(
    () => items.filter((i) => i.status === "PENDING" || i.status === "OPEN"),
    [items],
  );
  const retryItems = useMemo(
    () => items.filter((i) => i.status === "OPEN"),
    [items],
  );
  const doneItems = useMemo(
    () => items.filter((i) => i.status === "DONE" || i.status === "SKIPPED"),
    [items],
  );
  const [activeId, setActiveId] = useState(queue[0]?.id ?? items[0]?.id ?? "");
  const active = items.find((i) => i.id === activeId) ?? queue[0] ?? null;
  const [disposition, setDisposition] = useState<string>("NO_ANSWER");
  const [notes, setNotes] = useState("");
  const [followUp, setFollowUp] = useState(
    defaultFollowUp === "none" ? "2h" : defaultFollowUp,
  );
  const [customFollowUp, setCustomFollowUp] = useState(() =>
    toLocalDateTimeInput(tomorrowEleven()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [filter, setFilter] = useState<"open" | "retry" | "done" | "all">("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [briefOpen, setBriefOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [showMoreDispositions, setShowMoreDispositions] = useState(false);

  const selectedDispositionMeta = useMemo(
    () => getDisposition(disposition),
    [disposition],
  );
  const isKeepOpen = Boolean(selectedDispositionMeta?.keepOpen);
  const showFollowUp =
    isKeepOpen || disposition === "POSSIBLE_BUYER" || disposition === "INTERESTED";
  const isExtraDisposition = !QUICK.some((q) => q.value === disposition);

  function selectDisposition(nextVal: string) {
    setDisposition(nextVal);
    const meta = getDisposition(nextVal);
    if (meta?.keepOpen && followUp === "none") {
      setFollowUp("2h");
    }
  }

  function selectLeadRow(item: WorkItem) {
    setActiveId(item.id);
    setNotes("");
    setError(null);
    setTransferOpen(false);
    setCopiedPhone(false);
    if (item.disposition) selectDisposition(item.disposition);
  }

  function appendQuickNote(phrase: string) {
    setNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return phrase;
      if (trimmed.toLowerCase().includes(phrase.toLowerCase())) return prev;
      return `${trimmed}. ${phrase}`;
    });
  }

  async function copyPhoneNumber(phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      /* ignore clipboard denial */
    }
  }

  function getDuplicateOtherCallers(item: WorkItem): string[] {
    const info = duplicateCallers[item.contactId];
    if (!info?.isDuplicate) return [];
    const selfId = sheetAssignedToId ?? currentUserId;
    const others = info.touches
      .filter((t) => t.userId !== selfId)
      .map((t) => t.fullName);
    return [...new Set(others.length > 0 ? others : info.touches.map((t) => t.fullName))];
  }

  const visible = useMemo(() => {
    const base =
      filter === "open"
        ? queue
        : filter === "retry"
          ? retryItems
          : filter === "done"
            ? doneItems
            : items;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.contactName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q),
    );
  }, [doneItems, filter, items, queue, retryItems, searchQuery]);

  const activeVisibleIndex = useMemo(
    () => (active ? visible.findIndex((v) => v.id === active.id) : -1),
    [visible, active],
  );

  const completedCount = doneItems.length;
  const progressPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  function logDialAttempt(projectLeadId: string) {
    // Keepalive telemetry so native tel: link immediately opens the mobile dial pad with zero async blocking
    void fetch("/api/telephony/click-to-call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectLeadId }),
      keepalive: true,
    }).catch(() => {});
  }

  async function dialMaskedLead(projectLeadId: string, phone: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/telephony/click-to-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectLeadId }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        mode?: string;
        telUrl?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error ?? "Could not start call");
        return;
      }
      if (data?.mode === "tel" || data?.telUrl) {
        window.location.href = data.telUrl || buildTelHref(phone);
      }
    } catch {
      setError("Network error while starting call");
    } finally {
      setBusy(false);
    }
  }

  async function saveDisposition(nextDisposition = disposition) {
    if (!active) return;
    setBusy(true);
    setError(null);
    try {
      const meta = getDisposition(nextDisposition);
      const effectiveFollowUp = meta?.keepOpen && followUp === "none" ? "2h" : followUp;
      if (effectiveFollowUp !== followUp) {
        setFollowUp(effectiveFollowUp);
      }
      const body: Record<string, unknown> = {
        disposition: nextDisposition,
        notes: notes.trim() || null,
      };
      if (meta?.keepOpen) {
        const iso = followUpIso(effectiveFollowUp, customFollowUp);
        if (!iso) {
          setError("Please pick a valid follow-up date and time.");
          setBusy(false);
          return;
        }
        body.nextFollowUpAt = iso;
      } else if (
        effectiveFollowUp !== "none" &&
        (nextDisposition === "POSSIBLE_BUYER" || nextDisposition === "INTERESTED")
      ) {
        const iso = followUpIso(effectiveFollowUp, customFollowUp);
        if (iso) body.nextFollowUpAt = iso;
      }

      const res = await fetch(`/api/call-sheets/${sheetId}/items/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Could not save");
        return;
      }
      setNotes("");
      const remaining = queue.filter((i) => i.id !== active.id);
      if (remaining[0]) setActiveId(remaining[0].id);
      router.refresh();
    } catch {
      setError("Network error while saving disposition");
    } finally {
      setBusy(false);
    }
  }

  async function skipLead() {
    if (!active) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/call-sheets/${sheetId}/items/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SKIP", notes: notes.trim() || null }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Could not skip lead");
        return;
      }
      setNotes("");
      const remaining = queue.filter((i) => i.id !== active.id);
      if (remaining[0]) setActiveId(remaining[0].id);
      router.refresh();
    } catch {
      setError("Network error while skipping lead");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Clean Progress Bar */}
      <div className="rounded-2xl border border-border bg-surface px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">
              {completedCount} of {items.length} called ({progressPct}%)
            </span>
            <Badge tone="neutral" className="gap-1 font-normal">
              <Calendar className="h-3 w-3" />
              {formatDate(allottedDate, "dd MMM yyyy")}
            </Badge>
            {isCarryover ? (
              <Badge tone="warning">
                Carryover from {formatDate(allottedDate, "dd MMM")}
              </Badge>
            ) : null}
          </div>
          <span className="font-medium tabular-nums text-muted">
            {queue.length} to call · {doneItems.length} done
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Queue Sidebar (below active lead on mobile, left column on desktop) */}
        <aside
          id="lead-queue-list"
          className="order-2 flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:order-1"
        >
          <div className="space-y-2.5 border-b border-border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or phone…"
                className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
              />
            </div>
            <div
              className={cn(
                "grid gap-1 rounded-xl bg-bg p-1",
                isCaller ? "grid-cols-2" : "grid-cols-4",
              )}
            >
              {(isCaller
                ? ([
                    { key: "open", label: `To Call (${queue.length})` },
                    { key: "done", label: `Done (${doneItems.length})` },
                  ] as const)
                : ([
                    { key: "open", label: `Open (${queue.length})` },
                    { key: "retry", label: `Retry (${retryItems.length})` },
                    { key: "done", label: `Done (${doneItems.length})` },
                    { key: "all", label: `All (${items.length})` },
                  ] as const)
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={cn(
                    "truncate rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition-colors",
                    filter === tab.key
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:text-ink",
                  )}
                  onClick={() => setFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <ul className="mobile-scroll max-h-[55dvh] divide-y divide-border/70 overflow-y-auto lg:max-h-[68vh]">
            {visible.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-muted">
                {searchQuery ? "No matching leads." : "All caught up in this queue."}
              </li>
            ) : (
              visible.map((item) => {
                const otherCallers = getDuplicateOtherCallers(item);
                const isSelected = active?.id === item.id;
                const firstOther = otherCallers[0]?.split(" ")[0];
                const cleanUnit = formatUnit(item.preferredUnit);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => selectLeadRow(item)}
                      className={cn(
                        "flex w-full flex-col gap-1 border-l-4 px-3.5 py-3 text-left transition-colors hover:bg-bg/70",
                        isSelected
                          ? "border-l-accent bg-accent-soft ring-1 ring-inset ring-accent/20"
                          : "border-l-transparent",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "min-w-0 truncate text-[13px]",
                            isSelected ? "font-bold text-accent-ink" : "font-semibold text-ink",
                          )}
                        >
                          {item.contactName}
                        </span>
                        {queueStatusBadge(item.status, item.attemptCount)}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span className="truncate">
                          {cleanUnit ? `${cleanUnit} · ` : ""}
                          {formatTries(item.attemptCount)}
                        </span>
                        {otherCallers.length > 0 ? (
                          <span
                            title={`Also assigned to ${otherCallers.join(", ")}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-medium text-warning"
                          >
                            <Users className="h-2.5 w-2.5" />
                            Shared · {firstOther}
                            {otherCallers.length > 1 ? ` +${otherCallers.length - 1}` : ""}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </aside>

        {/* Active Lead Workspace (shown first on mobile!) */}
        <section className="order-1 flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:order-2">
          {!active ? (
            <div className="py-16 text-center text-sm text-muted">
              Select a lead from the list to start calling.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Mobile Quick Prev/Next Strip */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-bg/60 px-2 py-1.5 text-xs lg:hidden">
                <button
                  type="button"
                  disabled={activeVisibleIndex <= 0}
                  onClick={() => {
                    const prev = visible[activeVisibleIndex - 1];
                    if (prev) selectLeadRow(prev);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 font-medium text-ink active:bg-surface disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <a
                  href="#lead-queue-list"
                  className="inline-flex min-h-[36px] items-center px-2 font-semibold text-accent-ink hover:underline"
                >
                  {activeVisibleIndex >= 0
                    ? `Lead ${activeVisibleIndex + 1} of ${visible.length}`
                    : `${queue.length} in queue`}{" "}
                  · List ↓
                </a>
                <button
                  type="button"
                  disabled={activeVisibleIndex < 0 || activeVisibleIndex >= visible.length - 1}
                  onClick={() => {
                    const next = visible[activeVisibleIndex + 1];
                    if (next) selectLeadRow(next);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 font-medium text-ink active:bg-surface disabled:opacity-35"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Top Lead Header */}
              <div className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold tracking-tight text-ink sm:text-[1.4rem]">
                      {active.contactName}
                    </h2>
                    <StatusBadge status={active.stage} kind="lead" />
                    {active.intentTag ? <StatusBadge status={active.intentTag} /> : null}
                  </div>

                  {/* Clickable/Copyable Phone + Clean Requirement & Source */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-muted">
                    <button
                      type="button"
                      onClick={() =>
                        void copyPhoneNumber(canSeePhone ? active.phone : maskPhone(active.phone))
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg/60 px-2.5 py-1 font-semibold tabular-nums text-ink transition-colors hover:border-accent/40 hover:bg-accent-soft/30"
                      title="Copy phone number"
                    >
                      {formatDisplayPhone(
                        canSeePhone ? active.phone : maskPhone(active.phone),
                      )}
                      {copiedPhone ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-muted" />
                      )}
                    </button>
                    {formatUnit(active.preferredUnit) ? (
                      <span className="font-medium text-ink-soft">
                        {formatUnit(active.preferredUnit)}
                      </span>
                    ) : null}
                    {active.budgetMax ? (
                      <span>up to ₹{Math.round(active.budgetMax / 100000) / 10}L</span>
                    ) : null}
                    {formatSource(active.source) ? (
                      <span className="rounded-md bg-bg px-2 py-0.5 text-xs font-medium text-muted">
                        {formatSource(active.source)}
                      </span>
                    ) : null}
                  </div>

                  {/* Clear Shared-Lead Info Notice */}
                  {(() => {
                    const otherCallers = getDuplicateOtherCallers(active);
                    return otherCallers.length > 0 ? (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-warning/30 bg-warning-bg/70 px-2.5 py-1 text-xs font-medium text-warning">
                        <Users className="h-3.5 w-3.5 shrink-0" />
                        Heads up: This number is also active with {otherCallers.join(", ")}
                      </div>
                    ) : null;
                  })()}

                  {!isCaller ? (
                    <div>
                      <Link
                        href={`/leads/${active.leadId}`}
                        className="text-xs font-medium text-accent-ink hover:underline"
                      >
                        View full lead →
                      </Link>
                    </div>
                  ) : null}
                </div>

                {/* Primary Dial Action (Native tel: Link for Mobile Dial Pad) + Secondary Actions */}
                <div className="flex flex-col gap-2 sm:items-end">
                  {canSeePhone ? (
                    <a
                      href={buildTelHref(active.phone)}
                      onClick={() => logDialAttempt(active.leadId)}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(37,99,235,0.28)] transition-[transform,background-color] duration-150 hover:bg-accent-hover active:scale-[0.98] sm:h-10 sm:w-auto"
                    >
                      <Phone className="h-4 w-4" />
                      Call now
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(37,99,235,0.28)] transition-[transform,background-color] duration-150 hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 sm:h-10 sm:w-auto"
                      onClick={() => void dialMaskedLead(active.leadId, active.phone)}
                    >
                      <Phone className="h-4 w-4" />
                      Call now
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1 sm:flex-initial"
                      onClick={() => setBriefOpen(true)}
                    >
                      <MessageCircle className="h-4 w-4 text-success" />
                      {isCaller ? "Project & Brochure" : "WhatsApp / PDFs"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1 sm:flex-initial"
                      disabled={busy}
                      onClick={() => setTransferOpen((prev) => !prev)}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 text-accent" />
                      Transfer
                    </Button>
                    {!isCaller ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void skipLead()}
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        Skip
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Optional Transfer Panel */}
              {transferOpen ? (
                <div className="rounded-xl border border-border bg-bg/70 p-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                    Transfer {active.contactName}
                  </p>
                  <LeadTransfer
                    leadId={active.leadId}
                    currentProjectId={projectBrief.id}
                    currentAssigneeId={sheetAssignedToId}
                    projects={projects}
                    callers={callers}
                    sourceCallSheetItemId={active.id}
                    onCancel={() => setTransferOpen(false)}
                    onTransferred={() => {
                      setTransferOpen(false);
                      setNotes("");
                      const remaining = queue.filter((i) => i.id !== active.id);
                      if (remaining[0]) setActiveId(remaining[0].id);
                      router.refresh();
                    }}
                  />
                </div>
              ) : null}

              {/* Previous Lead Notes Callout */}
              {active.leadNotes ? (
                <div className="rounded-xl border border-border/80 bg-bg/60 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Previous note
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                    {active.leadNotes}
                  </p>
                </div>
              ) : null}

              {/* Step 1: Balanced Outcome Grid */}
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">1. Pick what happened</p>
                  <button
                    type="button"
                    onClick={() => setShowMoreDispositions((v) => !v)}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    {showMoreDispositions || isExtraDisposition
                      ? "Hide extra options"
                      : "More options…"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {QUICK.map((q) => {
                    const Icon = q.icon;
                    const selected = disposition === q.value;
                    return (
                      <button
                        key={q.value}
                        type="button"
                        disabled={busy}
                        onClick={() => selectDisposition(q.value)}
                        className={cn(
                          "flex min-h-[48px] items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-2.5 text-left text-[13px] font-medium text-ink transition-all duration-150 hover:border-border-strong hover:bg-bg/40 active:scale-[0.98] disabled:opacity-50 sm:gap-2.5 sm:px-3",
                          selected && q.selectedStyle,
                          selected && "font-semibold shadow-sm",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                            q.iconBg,
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{q.label}</span>
                        {selected ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {showMoreDispositions || isExtraDisposition ? (
                  <label className="mt-3 block">
                    <span className="mb-1.5 block text-xs font-medium text-muted">
                      All call outcomes
                    </span>
                    <Select
                      value={disposition}
                      onChange={(e) => selectDisposition(e.target.value)}
                    >
                      {DISPOSITIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                          {d.keepOpen ? " (stays open)" : ""}
                        </option>
                      ))}
                    </Select>
                  </label>
                ) : null}
              </div>

              {/* Step 2: 1-Tap Follow-Up Pills + Custom Date/Time Picker */}
              {showFollowUp ? (
                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    <Clock className="h-3.5 w-3.5 text-accent" />
                    2. When to call back{" "}
                    <span className="font-normal text-muted">
                      {isKeepOpen ? "(required · alerts 15m before & on time)" : "(optional)"}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {FOLLOW_UP_OPTIONS.filter(
                      (o) => !(o.value === "none" && isKeepOpen),
                    ).map((opt) => {
                      const activeChip = followUp === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={busy}
                          onClick={() => setFollowUp(opt.value)}
                          className={cn(
                            "min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-all",
                            activeChip
                              ? "border-accent bg-accent text-white shadow-sm"
                              : "border-border bg-bg/50 text-ink-soft hover:border-border-strong hover:bg-bg",
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {followUp === "custom" ? (
                    <label className="block max-w-xs">
                      <span className="mb-1 block text-xs text-muted">
                        Pick exact date &amp; time
                      </span>
                      <Input
                        type="datetime-local"
                        value={customFollowUp}
                        onChange={(e) => setCustomFollowUp(e.target.value)}
                        className="h-11 sm:h-10"
                      />
                    </label>
                  ) : null}
                </div>
              ) : null}

              {/* Step 3: Short Note + Quick Tap Chips */}
              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold text-ink">
                    {showFollowUp ? "3. Short note" : "2. Short note"}{" "}
                    <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)]"
                    placeholder="Add budget, BHK preference, or callback reminder…"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted">Quick add:</span>
                  {QUICK_NOTES.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      disabled={busy}
                      onClick={() => appendQuickNote(phrase)}
                      className="rounded-full border border-border bg-bg/60 px-2.5 py-0.5 text-[11px] text-ink-soft transition-colors hover:border-accent/40 hover:bg-accent-soft/40 hover:text-accent-ink"
                    >
                      + {phrase}
                    </button>
                  ))}
                </div>
              </div>

              {error ? <p className="text-sm text-danger">{error}</p> : null}

              {/* Clean Footer Submit Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/80 pt-4">
                <Button
                  type="button"
                  variant="accent"
                  disabled={busy}
                  onClick={() => void saveDisposition()}
                  className="h-11 w-full px-5 text-sm font-semibold shadow-sm sm:h-10 sm:w-auto"
                >
                  {busy ? "Saving…" : "Save & next lead →"}
                </Button>
                {isCaller ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void skipLead()}
                    className="w-full rounded-lg px-2.5 py-1.5 text-center text-xs font-medium text-muted transition-colors hover:bg-bg hover:text-ink disabled:opacity-50 sm:w-auto"
                  >
                    Skip for now
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </section>
      </div>

      <ProjectBriefDrawer
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        project={projectBrief}
        simpleMode={isCaller}
        lead={
          active
            ? { id: active.leadId, contactName: active.contactName, phone: active.phone }
            : null
        }
      />
    </div>
  );
}
