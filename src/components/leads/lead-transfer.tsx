"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";

export type TransferProjectOption = {
  id: string;
  name: string;
};

export type TransferCallerOption = {
  id: string;
  fullName: string;
  role?: string;
};

export type TransferSuccessPayload = {
  leadId: string;
  targetProject: { id: string; name: string };
  targetCaller: { id: string; fullName: string };
  sheet: { id: string; name: string } | null;
};

export function LeadTransfer({
  leadId,
  currentProjectId,
  currentAssigneeId,
  projects,
  callers,
  sourceCallSheetItemId,
  defaultAddToTodaySheet = true,
  onTransferred,
  onCancel,
}: {
  leadId: string;
  currentProjectId: string;
  currentAssigneeId?: string | null;
  projects: TransferProjectOption[];
  callers: TransferCallerOption[];
  sourceCallSheetItemId?: string | null;
  defaultAddToTodaySheet?: boolean;
  onTransferred?: (result: TransferSuccessPayload) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [targetProjectId, setTargetProjectId] = useState(
    currentProjectId || projects[0]?.id || "",
  );
  const [targetCallerId, setTargetCallerId] = useState(
    () =>
      callers.find((c) => c.id !== currentAssigneeId)?.id ??
      callers[0]?.id ??
      "",
  );
  const [note, setNote] = useState("");
  const [addToTodaySheet, setAddToTodaySheet] = useState(defaultAddToTodaySheet);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleTransfer() {
    if (!targetProjectId || !targetCallerId) return;
    setBusy(true);
    setError(null);
    setSuccess(null);

    const res = await sendJson<TransferSuccessPayload>(
      `/api/leads/${leadId}/transfer`,
      "POST",
      {
        targetProjectId,
        targetCallerId,
        note: note.trim() || null,
        sourceCallSheetItemId: sourceCallSheetItemId ?? null,
        addToTodaySheet,
      },
    );

    setBusy(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setNote("");
    setSuccess(
      `Transferred to ${res.data.targetCaller.fullName} (${res.data.targetProject.name}).`,
    );
    if (onTransferred) {
      onTransferred(res.data);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Target Project</span>
          <Select
            aria-label="Target Project"
            value={targetProjectId}
            disabled={busy}
            onChange={(e) => {
              setTargetProjectId(e.target.value);
              setError(null);
              setSuccess(null);
            }}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.id === currentProjectId ? " (current)" : ""}
              </option>
            ))}
          </Select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Target Caller</span>
          <Select
            aria-label="Target Caller"
            value={targetCallerId}
            disabled={busy}
            onChange={(e) => {
              setTargetCallerId(e.target.value);
              setError(null);
              setSuccess(null);
            }}
          >
            <option value="">Select target caller…</option>
            {callers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
                {c.role ? ` · ${c.role.replace(/_/g, " ").toLowerCase()}` : ""}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          Transfer note (optional)
        </span>
        <Input
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Language preference, budget, reason for transfer…"
        />
      </label>

      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink">
        <input
          type="checkbox"
          checked={addToTodaySheet}
          disabled={busy}
          onChange={(e) => setAddToTodaySheet(e.target.checked)}
          className="h-4 w-4 rounded border-border text-accent focus:ring-accent"
        />
        <span>Add to target caller&apos;s today sheet</span>
      </label>

      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {success ? <p className="text-xs text-success">{success}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="accent"
          disabled={busy || !targetProjectId || !targetCallerId}
          onClick={() => void handleTransfer()}
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          {busy ? "Transferring…" : "Transfer lead"}
        </Button>
        {onCancel ? (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
