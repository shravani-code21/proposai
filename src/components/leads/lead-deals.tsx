"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListPanel } from "@/components/patterns/section";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";
import { formatCurrency } from "@/lib/format";

export type DealUnit = {
  id: string;
  label: string;
  status: string;
  basePrice: number | null;
  heldForLead: boolean;
};

export type DealRecord = {
  id: string;
  kind: "hold" | "quote" | "booking";
  title: string;
  status: string;
  detail: string;
  href: string;
  canRelease?: boolean;
};

export function LeadDeals({
  leadId,
  projectId,
  units,
  records,
  approvedSheets,
  isManager,
  canAct,
}: {
  leadId: string;
  projectId: string;
  canAct: boolean;
  units: DealUnit[];
  records: DealRecord[];
  approvedSheets: { id: string; unitId: string; name: string; total: number }[];
  isManager: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"hold" | "book" | null>(null);
  const [unitId, setUnitId] = useState("");
  const [hours, setHours] = useState("48");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("200000");
  const [sheetId, setSheetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const holdable = units.filter((u) => u.status === "AVAILABLE");
  const bookable = units.filter((u) => u.status === "AVAILABLE" || u.heldForLead);
  const options = mode === "hold" ? holdable : bookable;
  const sheetsForUnit = approvedSheets.filter((s) => s.unitId === unitId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!unitId) return setError("Pick a unit");
    setBusy(true);
    setError(null);
    setNotice(null);
    const res =
      mode === "hold"
        ? await sendJson<{ hold: { status: string } }>("/api/holds", "POST", {
            unitId,
            projectLeadId: leadId,
            hours: Number(hours),
            reason: reason || null,
          })
        : await sendJson("/api/bookings", "POST", {
            unitId,
            projectLeadId: leadId,
            bookingAmount: Number(amount),
            costSheetId: sheetId || null,
          });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setNotice(
      mode === "hold"
        ? (res.data as { hold: { status: string } }).hold.status === "PENDING_APPROVAL"
          ? "Hold requested. A manager has been notified to approve it."
          : "Unit held."
        : "Token booking created. Managers and accounts have been notified to confirm it.",
    );
    setMode(null);
    setUnitId("");
    setReason("");
    router.refresh();
  }

  async function release(holdId: string) {
    setBusy(true);
    const res = await sendJson(`/api/holds/${holdId}`, "PATCH", { action: "release" });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <ListPanel>
        {records.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">
            No holds, quotes or bookings for this lead yet.
          </p>
        ) : (
          records.map((r, i) => (
            <div
              key={`${r.kind}-${r.id}`}
              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
            >
              <div className="min-w-0">
                <Link href={r.href} className="text-[14px] font-medium text-ink hover:underline">
                  {r.title}
                </Link>
                <p className="mt-0.5 text-[12px] text-muted">{r.detail}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={r.status} />
                {r.canRelease ? (
                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void release(r.id)}>
                    Release
                  </Button>
                ) : null}
              </div>
            </div>
          ))
        )}
      </ListPanel>

      {canAct ? (
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "hold" ? "accent" : "outline"}
          onClick={() => {
            setMode(mode === "hold" ? null : "hold");
            setUnitId("");
            setError(null);
          }}
        >
          {isManager ? "Hold a unit" : "Request a hold"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "book" ? "accent" : "outline"}
          onClick={() => {
            setMode(mode === "book" ? null : "book");
            setUnitId(units.find((u) => u.heldForLead)?.id ?? "");
            setError(null);
          }}
        >
          Book with token
        </Button>
        <Link
          href={`/projects/${projectId}/inventory`}
          className="inline-flex h-8 items-center px-2 text-xs font-semibold text-muted hover:text-ink"
        >
          Browse inventory
        </Link>
      </div>
      ) : null}

      {canAct && mode ? (
        <ListPanel className="p-4 sm:p-5">
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-[13px] text-muted">Unit</label>
              <Select value={unitId} onChange={(e) => { setUnitId(e.target.value); setSheetId(""); }} required>
                <option value="">
                  {options.length ? "Select a unit" : "No units available in this project"}
                </option>
                {options.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                    {u.basePrice ? ` · ${formatCurrency(u.basePrice, { compact: true })}` : ""}
                    {u.heldForLead ? " · held for this lead" : ""}
                  </option>
                ))}
              </Select>
            </div>
            {mode === "hold" ? (
              <>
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
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Family review, loan approval…" />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block text-[13px] text-muted">Token amount (₹)</label>
                  <Input
                    type="number"
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] text-muted">Cost sheet</label>
                  <Select value={sheetId} onChange={(e) => setSheetId(e.target.value)}>
                    <option value="">Base price</option>
                    {sheetsForUnit.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {formatCurrency(s.total)}
                      </option>
                    ))}
                  </Select>
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" variant="accent" disabled={busy}>
                {busy
                  ? "Saving…"
                  : mode === "hold"
                    ? isManager
                      ? "Hold unit"
                      : "Send for approval"
                    : "Create token booking"}
              </Button>
            </div>
          </form>
        </ListPanel>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {notice ? <p className="text-sm text-success">{notice}</p> : null}
    </div>
  );
}