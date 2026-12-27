"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";
import { ROLE_LABELS, type Role } from "@/lib/rbac";

export function UserRoleSelect({
  userId,
  role,
  roles,
  disabled,
}: {
  userId: string;
  role: string;
  roles: Role[];
  disabled: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [value, setValue] = useState(role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (disabled) return <span>{ROLE_LABELS[role as Role] ?? role}</span>;

  return (
    <div>
      <Select
        value={value}
        disabled={busy}
        className="h-8 w-auto min-w-[9rem] text-xs"
        onChange={async (e) => {
          const next = e.target.value;
          const ok = await confirm({
            title: `Change role to ${ROLE_LABELS[next as Role]}?`,
            description: "The user will be notified immediately and access updates within two minutes.",
            confirmLabel: "Change role",
            variant: "warning",
          });
          if (!ok) return;
          setBusy(true);
          setError(null);
          const res = await sendJson(`/api/admin/users/${userId}`, "PATCH", { role: next });
          setBusy(false);
          if (!res.ok) return setError(res.error);
          setValue(next);
          router.refresh();
        }}
      >
        {roles.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </Select>
      {error ? <p className="mt-1 text-[11px] text-danger">{error}</p> : null}
    </div>
  );
}

export function UserAccessActions({
  userId,
  isActive,
  isSelf,
}: {
  userId: string;
  isActive: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setNote(null);
    const res = await sendJson<{ inviteUrl?: string; emailed?: boolean }>(`/api/admin/users/${userId}`, "PATCH", body);
    setBusy(false);
    if (!res.ok) return setNote(res.error);
    if (body.action === "send_link") {
      setNote(res.data.emailed ? "Link emailed" : (res.data.inviteUrl ?? "Link created"));
    }
    router.refresh();
  }

  if (isSelf) return <span className="text-[12px] text-muted">You</span>;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        {isActive ? (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void patch({ action: "send_link" })}>
            Login link
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant={isActive ? "outline" : "accent"}
          disabled={busy}
          onClick={async () => {
            if (isActive) {
              const ok = await confirm({
                title: "Deactivate this user?",
                description:
                  "They will be signed out and any open leads assigned to them will be returned to the unassigned pool.",
                confirmLabel: "Deactivate",
                variant: "danger",
              });
              if (!ok) return;
            }
            void patch({ isActive: !isActive });
          }}
        >
          {isActive ? "Deactivate" : "Reactivate"}
        </Button>
      </div>
      {note ? <p className="max-w-[18rem] break-all text-right text-[11px] text-muted">{note}</p> : null}
    </div>
  );
}
