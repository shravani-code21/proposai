"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput, PasswordStrengthMeter } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { sendJson } from "@/lib/client-api";
import { ROLE_LABELS, type Role } from "@/lib/rbac";
import { evaluatePassword, validateEmailClient } from "@/lib/validation";

export function InviteUserForm({ roles }: { roles: Role[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("TELECALLER");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    email: string;
    emailed: boolean;
    usedTemporaryPassword?: boolean;
    inviteUrl?: string;
  } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (fullName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    const emailErr = validateEmailClient(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (temporaryPassword && !evaluatePassword(temporaryPassword).valid) {
      setError("Temporary password must be at least 8 characters and include a letter and number.");
      return;
    }

    setBusy(true);
    const res = await sendJson<{
      emailed: boolean;
      usedTemporaryPassword?: boolean;
      inviteUrl?: string;
    }>("/api/admin/users", "POST", {
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || null,
      role,
      temporaryPassword: temporaryPassword || undefined,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setResult({
      email: email.trim().toLowerCase(),
      emailed: res.data.emailed,
      usedTemporaryPassword: res.data.usedTemporaryPassword,
      inviteUrl: res.data.inviteUrl,
    });
    setFullName("");
    setEmail("");
    setPhone("");
    setTemporaryPassword("");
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
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Full name</label>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Work email</label>
          <Input
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] text-muted">Phone (optional)</label>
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
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-[13px] text-muted">
            Temporary password (optional — leave blank to send invite link)
          </label>
          <PasswordInput
            value={temporaryPassword}
            onChange={(e) => setTemporaryPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Min 8 chars, letter + number"
          />
          <PasswordStrengthMeter password={temporaryPassword} />
          <p className="mt-1 text-[12px] text-muted">
            On first login, the user will be prompted to set their own password and complete their profile.
          </p>
        </div>
        {error ? (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger sm:col-span-2">
            {error}
          </p>
        ) : null}
        {result ? (
          <div className="rounded-lg border border-success/30 bg-success-bg p-3 text-[13px] sm:col-span-2">
            <p className="text-ink">
              {result.usedTemporaryPassword
                ? `${result.email} created with a temporary password. They will be prompted to change it on first login.`
                : result.emailed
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
            {busy ? "Creating…" : temporaryPassword ? "Create user" : "Send invite"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
      </form>
    </ListPanel>
  );
}
