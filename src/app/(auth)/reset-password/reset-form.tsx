"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput, PasswordStrengthMeter } from "@/components/ui/password-input";
import { evaluatePassword } from "@/lib/validation";

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tokenFromUrl = searchParams.get("token") ?? "";
  const [token, setToken] = useState(tokenFromUrl);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const strength = evaluatePassword(password);
  const mismatch = confirm.length > 0 && password !== confirm;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token.trim()) {
      setError("Reset token is required.");
      return;
    }
    if (!strength.valid) {
      setError("Password must be at least 8 characters and include a letter and a number.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), password }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Could not update password.");
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/login?reset=1"), 1200);
    } catch {
      setError("Network error or timeout. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">
        Choose a new password
      </h1>
      <p className="mt-1.5 text-sm text-muted">
        At least 8 characters, with a letter and a number.
      </p>
      {done ? (
        <p className="mt-6 rounded-lg border border-success/30 bg-success-bg px-3 py-2 text-sm text-success">
          Password updated. Redirecting to sign in…
        </p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
          {!tokenFromUrl ? (
            <div>
              <label htmlFor="token" className="mb-1.5 block text-[13px] text-muted">
                Reset token
              </label>
              <Input
                id="token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
            </div>
          ) : null}
          <div>
            <label htmlFor="password" className="mb-1.5 block text-[13px] text-muted">
              New password
            </label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <PasswordStrengthMeter password={password} />
          </div>
          <div>
            <label htmlFor="confirm" className="mb-1.5 block text-[13px] text-muted">
              Confirm password
            </label>
            <PasswordInput
              id="confirm"
              autoComplete="new-password"
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-invalid={mismatch}
              className={mismatch ? "border-danger focus-visible:border-danger" : undefined}
              required
            />
            {mismatch ? (
              <p role="alert" className="mt-1.5 text-xs text-danger">
                Passwords do not match.
              </p>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="accent" className="w-full" disabled={busy || !token.trim()}>
            {busy ? "Updating…" : "Update password"}
          </Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-muted">
        <Link href="/login" className="text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
