"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";
import { ROLE_LABELS, type Role } from "@/lib/rbac";

export function InviteUserForm({ roles }: { roles: Role[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("TELECALLER");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; emailed: boolean; inviteUrl?: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await sendJson<{ emailed: boolean; inviteUrl?: string }>("/api/admin/users", "POST", {
      fullName,
      email,
      phone: phone || null,
      role,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setResult({ email, emailed: res.data.emailed, inviteUrl: res.data.inviteUrl });
    setFullName("");
    setEmail("");
    setPhone("");
    router.refresh();
  }

  if (!open) {
    return (
      <Button type="button" variant="accent" size="sm" onClick={() => setOpen(true)}>
        Invite user
      </Button>
    );
  }

  return (
    <ListPanel className="mb-6 p-5 sm:p-6">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Full name</label>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Work email</label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Phone (for WhatsApp alerts)</label>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91…" />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Role</label>
          <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>
        {error ? <p className="text-sm text-danger sm:col-span-2">{error}</p> : null}
        {result ? (
          <div className="rounded-lg border border-border bg-bg/60 p-3 text-[13px] sm:col-span-2">
            <p className="text-ink">
              {result.emailed
                ? `Invite emailed to ${result.email}.`
                : `${result.email} added. Email isn't configured, so share this set-password link (valid 72h):`}
            </p>
            {result.inviteUrl ? (
              <p className="mt-1 break-all font-mono text-[12px] text-muted">{result.inviteUrl}</p>
            ) : null}
          </div>
        ) : null}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" variant="accent" disabled={busy}>
            {busy ? "Inviting…" : "Send invite"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
      </form>
    </ListPanel>
  );
}
