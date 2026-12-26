"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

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

export function LeadUpdateForm({
  leadId,
  initial,
}: {
  leadId: string;
  initial: {
    stage: string;
    notes: string | null;
    preferredUnit: string | null;
    budgetMin: number | null;
    budgetMax: number | null;
  };
}) {
  const router = useRouter();
  const [stage, setStage] = useState(initial.stage);
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [preferredUnit, setPreferredUnit] = useState(initial.preferredUnit ?? "");
  const [budgetMin, setBudgetMin] = useState(
    initial.budgetMin != null ? String(initial.budgetMin) : "",
  );
  const [budgetMax, setBudgetMax] = useState(
    initial.budgetMax != null ? String(initial.budgetMax) : "",
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage,
        notes: notes.trim() || null,
        preferredUnit: preferredUnit.trim() || null,
        budgetMin: budgetMin ? Number(budgetMin) : null,
        budgetMax: budgetMax ? Number(budgetMax) : null,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Could not save changes");
      return;
    }
    setMessage("Lead updated");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-muted">Stage</span>
          <Select value={stage} onChange={(e) => setStage(e.target.value)}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-muted">
            Preferred unit / config
          </span>
          <Input
            value={preferredUnit}
            onChange={(e) => setPreferredUnit(e.target.value)}
            placeholder="e.g. 3BHK East"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-muted">Budget min (₹)</span>
          <Input
            type="number"
            min={0}
            value={budgetMin}
            onChange={(e) => setBudgetMin(e.target.value)}
            placeholder="8500000"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-muted">Budget max (₹)</span>
          <Input
            type="number"
            min={0}
            value={budgetMax}
            onChange={(e) => setBudgetMax(e.target.value)}
            placeholder="12000000"
          />
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] text-muted">Notes</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted-2 transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)]"
          placeholder="Call summary, objections, next step…"
        />
      </label>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}
      <Button type="submit" variant="accent" disabled={saving}>
        {saving ? "Saving…" : "Save updates"}
      </Button>
    </form>
  );
}
