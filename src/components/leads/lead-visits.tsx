"use client";

import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListPanel } from "@/components/patterns/section";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { localInputToIso, sendJson, toLocalInput } from "@/lib/client-api";

export type VisitRow = {
  id: string;
  scheduledAt: string;
  status: string;
  feedback: string | null;
  userId: string;
  userName: string;
};

type Mode = "complete" | "reschedule" | "no_show" | "cancel";

const OPEN = ["SCHEDULED", "RESCHEDULED"];

function defaultSlot() {
  const d = new Date(Date.now() + 24 * 60 * 60_000);
  d.setHours(11, 0, 0, 0);
  return toLocalInput(d);
}

export function LeadVisits({
  leadId,
  visits,
  executives,
  viewerId,
  canSchedule,
  canManageAll,
  viewerIsAssignee,
}: {
  leadId: string;
  visits: VisitRow[];
  executives: { id: string; fullName: string }[];
  viewerId: string;
  canSchedule: boolean;
  canManageAll: boolean;
  viewerIsAssignee: boolean;
}) {
  const router = useRouter();
  const [when, setWhen] = useState(defaultSlot);
  const [executive, setExecutive] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<{ id: string; mode: Mode } | null>(null);
  const [text, setText] = useState("");
  const [moveTo, setMoveTo] = useState(defaultSlot);

  const hasOpen = visits.some((v) => OPEN.includes(v.status));

  async function schedule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await sendJson("/api/site-visits", "POST", {
      projectLeadId: leadId,
      scheduledAt: localInputToIso(when),
      userId: executive || null,
      note: note || null,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setNote("");
    router.refresh();
  }

  async function submitAction(visitId: string, mode: Mode) {
    setBusy(true);
    setError(null);
    const body =
      mode === "complete"
        ? { action: "complete", feedback: text }
        : mode === "reschedule"
          ? { action: "reschedule", scheduledAt: localInputToIso(moveTo), note: text || null }
          : { action: mode, note: text || null };
    const res = await sendJson(`/api/site-visits/${visitId}`, "PATCH", body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setActive(null);
    setText("");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <ListPanel>
        {visits.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">No site visits yet.</p>
        ) : (
          visits.map((visit, i) => {
            const open = OPEN.includes(visit.status);
            const mine = canManageAll || viewerIsAssignee || visit.userId === viewerId;
            const editing = active?.id === visit.id;
            return (
              <div key={visit.id} className={`px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[14px] font-medium text-ink">
                      {format(new Date(visit.scheduledAt), "EEE d MMM yyyy, h:mm a")}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">{visit.userName}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={visit.status} />
                    {open ? (
                      <a
                        href={`/api/calendar/ics?visitId=${visit.id}`}
                        className="text-[12px] font-medium text-accent hover:underline"
                      >
                        Add to calendar
                      </a>
                    ) : null}
                  </div>
                </div>
                {visit.feedback ? (
                  <p className="mt-1.5 text-[13px] text-muted">{visit.feedback}</p>
                ) : null}

                {open && mine ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      [
                        ["complete", "Mark completed"],
                        ["reschedule", "Reschedule"],
                        ["no_show", "No-show"],
                        ["cancel", "Cancel"],
                      ] as [Mode, string][]
                    ).map(([mode, label]) => (
                      <Button
                        key={mode}
                        type="button"
                        size="sm"
                        variant={editing && active?.mode === mode ? "accent" : "outline"}
                        onClick={() => {
                          setActive(editing && active?.mode === mode ? null : { id: visit.id, mode });
                          setText("");
                          setError(null);
                        }}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                ) : null}

                {editing && active ? (
                  <div className="mt-3 grid gap-2 rounded-lg border border-border bg-bg/60 p-3">
                    {active.mode === "reschedule" ? (
                      <Input
                        type="datetime-local"
                        value={moveTo}
                        onChange={(e) => setMoveTo(e.target.value)}
                      />
                    ) : null}
                    <Input
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={
                        active.mode === "complete"
                          ? "How did it go? Units liked, objections, next step"
                          : "Reason (optional)"
                      }
                    />
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="accent"
                        disabled={busy || (active.mode === "complete" && text.trim().length < 2)}
                        onClick={() => void submitAction(visit.id, active.mode)}
                      >
                        {busy ? "Saving…" : "Save"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </ListPanel>

      {canSchedule && !hasOpen ? (
        <ListPanel className="p-4 sm:p-5">
          <form onSubmit={schedule} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <label className="mb-1.5 block text-[13px] text-muted">Visit date & time</label>
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] text-muted">Executive</label>
              <Select value={executive} onChange={(e) => setExecutive(e.target.value)}>
                <option value="">Auto (me or least busy field exec)</option>
                {executives.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? "Booking…" : "Schedule visit"}
            </Button>
            <div className="sm:col-span-3">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note for the executive (optional)"
              />
            </div>
          </form>
        </ListPanel>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
