"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";

export function UnitHoldForm({
  unitId,
  leads,
  isManager,
}: {
  unitId: string;
  leads: { id: string; name: string }[];
  isManager: boolean;
}) {
  const router = useRouter();
  const [leadId, setLeadId] = useState("");
  const [hours, setHours] = useState("48");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await sendJson<{ hold: { status: string } }>("/api/holds", "POST", {
      unitId,
      projectLeadId: leadId || null,
      hours: Number(hours),
      reason: reason || null,
    });
    setBusy(false);
    if (!res.ok) return setMessage({ ok: false, text: res.error });
    setMessage({
      ok: true,
      text:
        res.data.hold.status === "PENDING_APPROVAL"
          ? "Hold requested. Managers have been notified."
          : "Unit held.",
    });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="mb-1.5 block text-[13px] text-muted">For lead</label>
        <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
          <option value="">No lead (internal block)</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">Hold for</label>
        <Select value={hours} onChange={(e) => setHours(e.target.value)}>
          <option value="24">24 hours</option>
          <option value="48">48 hours</option>
          <option value="72">3 days</option>
          <option value="168">7 days</option>
        </Select>
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">Reason</label>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional" />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? "Saving…" : isManager ? "Hold unit" : "Request hold"}
        </Button>
        {message ? (
          <span className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>{message.text}</span>
        ) : null}
      </div>
    </form>
  );
}
