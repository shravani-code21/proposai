"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Play, X } from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { InteractiveDataTable as DataTable } from "@/components/patterns/data-table-client";
import { Badge } from "@/components/ui/badge";
import { canExport, canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { formatDate, formatDuration, formatTalkTime } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type CallRow = {
  id: string;
  leadId: string;
  contactName: string;
  phone: string;
  projectName: string;
  userName: string;
  direction: string;
  provider: string;
  outcome: string | null;
  durationSec: number | null;
  recordingUrl: string | null;
  calledAt: string;
};

function channelLabel(provider: string) {
  if (provider === "WHATSAPP") return "WhatsApp";
  if (provider === "EXOTEL") return "Exotel";
  if (provider === "MANUAL" || provider === "TEL" || provider === "NORMAL") return "Normal";
  return provider;
}

export function CallsClient({ calls, role }: { calls: CallRow[]; role: Role }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");
  const [channel, setChannel] = useState("");
  const [playing, setPlaying] = useState<CallRow | null>(null);
  const showPhone = canViewUnmaskedPhone(role) || role === "TELECALLER";

  const directions = useMemo(
    () => [...new Set(calls.map((c) => c.direction))].sort(),
    [calls],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calls.filter((c) => {
      if (direction && c.direction !== direction) return false;
      if (channel) {
        const label = channelLabel(c.provider).toUpperCase();
        if (label !== channel) return false;
      }
      if (!q) return true;
      return (
        c.contactName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.projectName.toLowerCase().includes(q) ||
        c.userName.toLowerCase().includes(q)
      );
    });
  }, [calls, search, direction, channel]);

  const totalTalkSec = useMemo(
    () => filtered.reduce((sum, c) => sum + (c.durationSec ?? 0), 0),
    [filtered],
  );
  const whatsappCount = useMemo(
    () => filtered.filter((c) => c.provider === "WHATSAPP").length,
    [filtered],
  );
  const recordedCount = useMemo(
    () => filtered.filter((c) => Boolean(c.recordingUrl)).length,
    [filtered],
  );

  const phoneLabel = (phone: string) => (showPhone ? phone : maskPhone(phone));

  return (
    <>
      <PageHeader
        title="Call log & recordings"
        description="Track every normal and WhatsApp call, talk time, and audio recordings."
      />

      <StatStrip
        items={[
          { label: "Total calls", value: String(filtered.length) },
          { label: "WhatsApp", value: String(whatsappCount) },
          { label: "Talk time", value: formatTalkTime(totalTalkSec) },
          { label: "Recorded", value: String(recordedCount) },
        ]}
      />

      {playing?.recordingUrl ? (
        <div className="mb-4 rounded-2xl border border-border bg-surface p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {playing.contactName} · {channelLabel(playing.provider)}
              </p>
              <p className="text-xs text-muted">
                {playing.userName} · {formatDate(playing.calledAt, "dd MMM yyyy HH:mm")} ·{" "}
                {formatDuration(playing.durationSec)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPlaying(null)}
              className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink"
              aria-label="Close audio player"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <audio src={playing.recordingUrl} controls autoPlay className="h-10 w-full" />
        </div>
      ) : null}

      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        canExport={canExport(role)}
        onExport={() =>
          downloadCsv(
            "calls",
            toCsv(filtered, [
              { key: "contactName", header: "Contact" },
              { key: "phone", header: "Phone", format: (v) => phoneLabel(String(v ?? "")) },
              { key: "projectName", header: "Project" },
              { key: "userName", header: "Caller" },
              { key: "provider", header: "Channel", format: (v) => channelLabel(String(v ?? "")) },
              { key: "direction", header: "Direction" },
              { key: "outcome", header: "Outcome" },
              { key: "durationSec", header: "Duration (sec)" },
              { key: "recordingUrl", header: "Recorded", format: (v) => (v ? "Yes" : "No") },
              { key: "calledAt", header: "Called at", format: (v) => formatDate(v as string) },
            ]),
            { entityType: "call_log", label: "Call log", rowCount: filtered.length },
          )
        }
        filters={[
          {
            key: "channel",
            label: "Channel",
            value: channel,
            options: [
              { label: "Normal", value: "NORMAL" },
              { label: "WhatsApp", value: "WHATSAPP" },
              { label: "Exotel", value: "EXOTEL" },
            ],
            onChange: setChannel,
          },
          {
            key: "direction",
            label: "Direction",
            value: direction,
            options: directions.map((d) => ({ label: d, value: d })),
            onChange: setDirection,
          },
        ]}
      />
      <DataTable
        rows={filtered}
        onRowClick={(r) => router.push(`/leads/${r.leadId}`)}
        columns={[
          { key: "contact", header: "Contact", render: (r) => r.contactName },
          {
            key: "phone",
            header: "Phone",
            render: (r) => (
              <a
                href={`tel:${r.phone}`}
                className="font-medium text-accent-ink hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {phoneLabel(r.phone)}
              </a>
            ),
          },
          {
            key: "channel",
            header: "Channel",
            render: (r) => (
              <Badge tone={r.provider === "WHATSAPP" ? "success" : "neutral"}>
                {channelLabel(r.provider)}
              </Badge>
            ),
          },
          { key: "user", header: "Caller", render: (r) => r.userName },
          { key: "outcome", header: "Outcome", render: (r) => r.outcome ?? "—" },
          {
            key: "duration",
            header: "Duration",
            render: (r) => (
              <span className="font-mono text-xs">{formatDuration(r.durationSec)}</span>
            ),
          },
          {
            key: "recording",
            header: "Recording",
            render: (r) =>
              r.recordingUrl ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPlaying(r);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-ink hover:bg-accent/15"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Play
                </button>
              ) : (
                <span className="text-muted">—</span>
              ),
          },
          {
            key: "when",
            header: "When",
            className: "text-muted",
            render: (r) => formatDate(r.calledAt, "dd MMM yyyy HH:mm"),
          },
        ]}
      />
    </>
  );
}
