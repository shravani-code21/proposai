"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { PasswordInput, PasswordStrengthMeter } from "@/components/ui/password-input";
import { evaluatePassword } from "@/lib/validation";

export function SecurityForm({
  initialPasswordChangedAt,
  isFirstLogin = false,
}: {
  initialPasswordChangedAt: string | null;
  isFirstLogin?: boolean;
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [lastChanged, setLastChanged] = useState<string | null>(initialPasswordChangedAt);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const strength = evaluatePassword(newPassword);
  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);

    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (!strength.valid) {
      setError("New password must be at least 8 characters and include a letter and a number.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a new password different from your current password.");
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
        signal: AbortSignal.timeout(15_000),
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
      setMessage(
        isFirstLogin
          ? "Password updated! Next, finish completing your profile."
          : "Password updated. A security alert has been sent to your account.",
      );
      router.refresh();
    } catch {
      setError("Network error or timeout while updating password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-5">
      <ListPanel className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-[13px]">
          <span className="text-muted">Last password change</span>
          <span className={lastChanged ? "font-medium text-ink" : "font-semibold text-warning"}>
            {lastChanged ?? "Action needed — set your own password"}
          </span>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sec-current" className="block text-[13px] font-medium text-ink">
            Current password
          </label>
          <PasswordInput
            id="sec-current"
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
          <PasswordInput
            id="sec-new"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            maxLength={128}
            required
          />
          <PasswordStrengthMeter password={newPassword} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sec-confirm" className="block text-[13px] font-medium text-ink">
            Confirm new password
          </label>
          <PasswordInput
            id="sec-confirm"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            maxLength={128}
            aria-invalid={mismatch}
            className={mismatch ? "border-danger focus-visible:border-danger" : undefined}
            required
          />
          {mismatch ? (
            <p role="alert" className="text-xs text-danger">
              New passwords do not match.
            </p>
          ) : null}
        </div>
      </ListPanel>

      {error ? (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-success/30 bg-success-bg px-3 py-2 text-sm text-success">
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? "Updating…" : "Update password"}
        </Button>
      </div>
    </form>
  );
}
