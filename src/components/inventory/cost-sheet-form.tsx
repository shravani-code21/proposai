"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";
import { costSheetTotal, MAX_DISCOUNT_SHARE } from "@/lib/cost-sheet";
import { formatCurrency } from "@/lib/format";

const FIELDS = [
  ["floorRise", "Floor rise"],
  ["parking", "Parking"],
  ["club", "Club & amenities"],
  ["other", "Other charges"],
  ["discount", "Discount"],
] as const;

type FieldKey = (typeof FIELDS)[number][0];

export function CostSheetForm({
  unitId,
  basePrice,
  leads,
  canApprove,
}: {
  unitId: string;
  basePrice: number | null;
  leads: { id: string; name: string }[];
  canApprove: boolean;
}) {
  const router = useRouter();
  const [leadId, setLeadId] = useState("");
  const [values, setValues] = useState<Record<FieldKey, string>>({
    floorRise: "0",
    parking: "350000",
    club: "175000",
    other: "0",
    discount: "0",
  });
  const [gst, setGst] = useState("0.05");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!basePrice) {
    return <p className="text-sm text-muted">Set a base price on this unit to build a quote.</p>;
  }

  const num = (k: FieldKey) => Math.max(0, Math.round(Number(values[k]) || 0));
  const { subtotal, total } = costSheetTotal({
    basePrice,
    floorRise: num("floorRise"),
    parking: num("parking"),
    club: num("club"),
    other: num("other"),
    discount: num("discount"),
    gstRate: Number(gst),
  });
  const discount = num("discount");
  const tooMuch = discount > basePrice * MAX_DISCOUNT_SHARE;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await sendJson<{ sheet: { status: string } }>("/api/cost-sheets", "POST", {
      unitId,
      projectLeadId: leadId || null,
      floorRise: num("floorRise"),
      parking: num("parking"),
      club: num("club"),
      other: num("other"),
      discount,
      gstRate: Number(gst),
    });
    setBusy(false);
    if (!res.ok) return setMessage({ ok: false, text: res.error });
    setMessage({
      ok: true,
      text:
        res.data.sheet.status === "PENDING_APPROVAL"
          ? "Quote saved. The discount was sent for approval."
          : "Quote saved.",
    });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <div className="sm:col-span-3">
        <label className="mb-1.5 block text-[13px] text-muted">For lead</label>
        <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
          <option value="">General quote (no lead)</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>
      </div>
      {FIELDS.map(([key, label]) => (
        <div key={key}>
          <label className="mb-1.5 block text-[13px] text-muted">{label} (₹)</label>
          <Input
            type="number"
            min={0}
            value={values[key]}
            onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
          />
        </div>
      ))}
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">GST</label>
        <Select value={gst} onChange={(e) => setGst(e.target.value)}>
          <option value="0.01">1% (affordable)</option>
          <option value="0.05">5%</option>
          <option value="0.12">12%</option>
          <option value="0.18">18%</option>
        </Select>
      </div>
      <div className="rounded-lg border border-border bg-bg/60 p-3 text-[13px] sm:col-span-3">
        <div className="flex justify-between text-muted">
          <span>Base {formatCurrency(basePrice)} + charges − discount</span>
          <span className="tabular-nums">{formatCurrency(subtotal)}</span>
        </div>
        <div className="mt-1 flex justify-between font-semibold text-ink">
          <span>All-inclusive total</span>
          <span className="tabular-nums">{formatCurrency(total)}</span>
        </div>
        {discount > 0 && !canApprove ? (
          <p className="mt-2 text-[12px] text-muted">
            Discounts need approval from a project head or director.
          </p>
        ) : null}
        {tooMuch ? (
          <p className="mt-2 text-[12px] text-danger">Discount cannot exceed 20% of base price.</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" variant="accent" disabled={busy || tooMuch}>
          {busy ? "Saving…" : discount > 0 && !canApprove ? "Save & request approval" : "Save quote"}
        </Button>
        {message ? (
          <span className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>{message.text}</span>
        ) : null}
      </div>
    </form>
  );
}
