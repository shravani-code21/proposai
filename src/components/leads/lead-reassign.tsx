"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";

export function LeadReassign({
  leadId,
  currentId,
  users,
}: {
  leadId: string;
  currentId: string | null;
  users: { id: string; fullName: string; role: string }[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(currentId ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    if (!value || value === currentId) return;
    setBusy(true);
    setMessage(null);
    const res = await sendJson("/api/leads/assign", "POST", { leadIds: [leadId], assignedToId: value });
    setBusy(false);
    setMessage(res.ok ? "Reassigned and notified" : res.error);
    if (res.ok) router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={value} onChange={(e) => setValue(e.target.value)} className="h-8 w-auto min-w-[12rem] text-xs">
        <option value="">Unassigned</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.fullName} · {u.role.replace(/_/g, " ").toLowerCase()}
          </option>
        ))}
      </Select>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy || !value || value === currentId}
        onClick={() => void save()}
      >
        {busy ? "Saving…" : "Reassign"}
      </Button>
      {message ? <span className="text-[12px] text-muted">{message}</span> : null}
    </div>
  );
}
