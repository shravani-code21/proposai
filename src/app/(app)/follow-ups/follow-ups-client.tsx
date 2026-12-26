"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, Phone, X } from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { MobileSectionTabs } from "@/components/patterns/mobile-section-tabs";
import { InteractiveDataTable as DataTable } from "@/components/patterns/data-table-client";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { isRetryDisposition } from "@/lib/lead-buckets";
import { canViewUnmaskedPhone, maskPhone, type Role } from "@/lib/rbac";

export type FollowUpRow = {
  id: string;
  name: string;
  phone: string;
  project: string;
  disposition: string | null;
  callStatus: string;
  stage: string;
  nextFollowUpAt: string | null;
  attempts: number;
  assigneeName: string | null;
};

type FollowTab = "today" | "overdue" | "upcoming" | "retry" | "all";

function toLocalInput(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 2 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FollowUpsClient({
  rows,
  role,
  todayStartIso,
  todayEndIso,
}: {
  rows: FollowUpRow[];
  role: Role;
  todayStartIso: string;
  todayEndIso: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<FollowTab>("today");
  const [editing, setEditing] = useState<FollowUpRow | null>(null);
  const [customDt, setCustomDt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showPhone = canViewUnmaskedPhone(role);
  const nowMs = useMemo(() => new Date(todayStartIso).getTime(), [todayStartIso]);
  const endMs = useMemo(() => new Date(todayEndIso).getTime(), [todayEndIso]);

  const bucketed = useMemo(() => {
    const overdue: FollowUpRow[] = [];
    const today: FollowUpRow[] = [];
    const upcoming: FollowUpRow[] = [];
    const retry: FollowUpRow[] = [];

    for (const r of rows) {
      if (isRetryDisposition(r.disposition)) retry.push(r);
      if (!r.nextFollowUpAt) {
        if (isRetryDisposition(r.disposition)) today.push(r);
        continue;
      }
      const ts = new Date(r.nextFollowUpAt).getTime();
      if (ts < nowMs) overdue.push(r);
      else if (ts <= endMs) today.push(r);
      else upcoming.push(r);
    }

    return { overdue, today, upcoming, retry, all: rows };
  }, [rows, nowMs, endMs]);

  const visible = bucketed[tab];

  async function saveReschedule() {
    if (!editing || !customDt) return;
    const dt = new Date(customDt);
    if (Number.isNaN(dt.getTime())) {
      setError("Pick a valid date and time");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/leads/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nextFollowUpAt: dt.toISOString(),
        callStatus: "OPEN",
      }),
    }).catch(() => null);
    setSaving(false);

    if (!res?.ok) {
      setError("Could not update follow-up time");
      return;
    }
    setEditing(null);
    router.refresh();
  }

  return (
    <>
      <PageHeader
        title="Follow-ups"
        description="Scheduled callbacks and no-answers. Alerts fire 15 minutes before and right at the scheduled time."
      />

      <StatStrip
        items={[
          { label: "Due today", value: String(bucketed.today.length) },
          { label: "Overdue", value: String(bucketed.overdue.length) },
          { label: "Upcoming", value: String(bucketed.upcoming.length) },
          { label: "No answer / retry", value: String(bucketed.retry.length) },
        ]}
      />

      {editing ? (
        <div className="mb-4 rounded-2xl border border-accent/30 bg-accent-soft/40 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-ink">
                Reschedule · {editing.name}
              </p>
              <p className="text-xs text-muted">
                You&apos;ll get notified 15 minutes before and right on time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg p-1.5 text-muted hover:text-ink"
              aria-label="Cancel reschedule"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              type="datetime-local"
              value={customDt}
              onChange={(e) => setCustomDt(e.target.value)}
              className="h-11 sm:h-10 sm:max-w-xs"
            />
            <Button
              type="button"
              variant="accent"
              disabled={saving}
              onClick={() => void saveReschedule()}
            >
              <Check className="h-4 w-4" />
              {saving ? "Saving…" : "Save time"}
            </Button>
          </div>
          {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}
        </div>
      ) : null}

      <MobileSectionTabs<FollowTab>
        className="mb-4"
        value={tab}
        onChange={setTab}
        items={[
          { id: "today", label: "Today", count: bucketed.today.length },
          { id: "overdue", label: "Overdue", count: bucketed.overdue.length },
          { id: "upcoming", label: "Upcoming", count: bucketed.upcoming.length },
          { id: "retry", label: "No Answer", count: bucketed.retry.length },
          { id: "all", label: "All", count: bucketed.all.length },
        ]}
      />

      <DataTable
        rows={visible}
        onRowClick={(r) => router.push(`/leads/${r.id}`)}
        emptyTitle="No follow-ups in this tab"
        columns={[
          {
            key: "name",
            header: "Contact",
            render: (r) => (
              <div>
                <Link
                  href={`/leads/${r.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-semibold text-accent-ink hover:underline"
                >
                  {r.name}
                </Link>
                <p className="text-xs text-muted">
                  {showPhone ? r.phone : maskPhone(r.phone)}
                </p>
              </div>
            ),
          },
          { key: "project", header: "Project", render: (r) => r.project },
          {
            key: "disposition",
            header: "Last result",
            render: (r) =>
              r.disposition ? (
                <Badge tone={isRetryDisposition(r.disposition) ? "warning" : "neutral"}>
                  {r.disposition.replace(/_/g, " ")}
                </Badge>
              ) : (
                "—"
              ),
          },
          {
            key: "followup",
            header: "Scheduled for",
            render: (r) => {
              if (!r.nextFollowUpAt) return "—";
              const overdue = new Date(r.nextFollowUpAt).getTime() < nowMs;
              return (
                <span className={overdue ? "font-semibold text-danger" : "text-ink"}>
                  {formatDate(r.nextFollowUpAt, "dd MMM yyyy, h:mm a")}
                </span>
              );
            },
          },
          {
            key: "stage",
            header: "Stage",
            render: (r) => <StatusBadge status={r.stage} kind="lead" />,
          },
          { key: "attempts", header: "Tries", render: (r) => String(r.attempts) },
          {
            key: "action",
            header: "Actions",
            render: (r) => (
              <div
                className="flex flex-wrap items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                {showPhone ? (
                  <a
                    href={`tel:${r.phone}`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-accent/30 bg-accent-soft px-2.5 text-xs font-medium text-accent-ink hover:bg-accent/15"
                  >
                    <Phone className="h-3 w-3" />
                    Call
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(r);
                    setCustomDt(toLocalInput(r.nextFollowUpAt));
                    setError(null);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-bg"
                >
                  <CalendarClock className="h-3 w-3 text-accent" />
                  Time
                </button>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
