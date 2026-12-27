"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const SHEET_STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"] as const;

export function SheetActions({
  sheetId,
  sheetName,
  status,
  assignedToId,
  callers,
  canManage,
  canExportSheet,
}: {
  sheetId: string;
  sheetName: string;
  status: string;
  assignedToId: string | null;
  callers: { id: string; fullName: string }[];
  canManage: boolean;
  canExportSheet: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patchSheet(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/call-sheets/${sheetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Could not update call sheet");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function deleteSheet() {
    const ok = await confirm({
      title: `Delete "${sheetName}"?`,
      description: "This call sheet and its queue links will be permanently removed. This cannot be undone.",
      confirmLabel: "Delete sheet",
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/call-sheets/${sheetId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Could not delete call sheet");
        return;
      }
      router.push("/call-sheets");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {canExportSheet ? (
          <>
            <a
              href={`/api/call-sheets/${sheetId}/export?format=xlsx`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <Download className="h-3.5 w-3.5" />
              Export Excel
            </a>
            <a
              href={`/api/call-sheets/${sheetId}/export?format=csv`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </>
        ) : null}

        {canManage ? (
          <>
            <Select
              aria-label="Assign caller"
              disabled={busy}
              value={assignedToId ?? ""}
              onChange={(e) => void patchSheet({ assignedToId: e.target.value || null })}
              className="h-8 w-full min-w-[140px] text-xs sm:w-40"
            >
              <option value="">Pool (unassigned)</option>
              {callers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Sheet status"
              disabled={busy}
              value={status}
              onChange={(e) => void patchSheet({ status: e.target.value })}
              className="h-8 w-full min-w-[120px] text-xs sm:w-32"
            >
              {SHEET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>

            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => void deleteSheet()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </>
        ) : null}
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
