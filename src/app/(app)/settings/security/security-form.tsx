"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SecurityForm({
  initialPasswordChangedAt,
}: {
  initialPasswordChangedAt: string | null;
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [lastChanged, setLastChanged] = useState<string | null>(initialPasswordChangedAt);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);

    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword.length > 128) {
      setError("New password must be at most 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        passwordChangedAt?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not update password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (data.passwordChangedAt) {
        setLastChanged(
          new Date(data.passwordChangedAt).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
        );
      }
      setMessage("Password updated. A security alert has been sent to your account.");
      router.refresh();
    } catch {
      setError("Network error while updating password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5">
      <ListPanel className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-[13px]">
          <span className="text-muted">Last password change</span>
          <span className="font-medium text-ink">{lastChanged ?? "Never changed"}</span>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sec-current" className="block text-[13px] font-medium text-ink">
            Current password
          </label>
          <Input
            id="sec-current"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sec-new" className="block text-[13px] font-medium text-ink">
            New password
          </label>
          <Input
            id="sec-new"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            maxLength={128}
            required
          />
          <p className="text-[12px] text-muted">Minimum 8 characters.</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sec-confirm" className="block text-[13px] font-medium text-ink">
            Confirm new password
          </label>
          <Input
            id="sec-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            maxLength={128}
            required
          />
        </div>
      </ListPanel>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}

      <div className="flex items-center gap-2">
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? "Updating…" : "Update password"}
        </Button>
      </div>
    </form>
  );
}
