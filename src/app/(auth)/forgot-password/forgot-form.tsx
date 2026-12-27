"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { validateEmailClient } from "@/lib/validation";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const emailError = touched ? validateEmailClient(email) : null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    const eErr = validateEmailClient(email);
    if (eErr) return;

    setBusy(true);
    setError(null);
    setMessage(null);
    setResetUrl(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        resetUrl?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error ?? "Could not start reset.");
        return;
      }
      setMessage(data?.message ?? "If an account exists, a reset link is ready.");
      if (data?.resetUrl) setResetUrl(data.resetUrl);
    } catch {
      setError("Network error or timeout. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">Reset password</h1>
      <p className="mt-1.5 text-sm text-muted">
        Enter your work email. We will prepare a one-hour reset link.
      </p>
      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-[13px] text-muted">
            Work email
          </label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={Boolean(emailError)}
            placeholder="you@company.com"
            className={emailError ? "border-danger focus-visible:border-danger" : undefined}
            required
          />
          {emailError ? (
            <p role="alert" className="mt-1.5 text-xs text-danger">
              {emailError}
            </p>
          ) : null}
        </div>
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
        {resetUrl ? (
          <p className="rounded-[10px] border border-border bg-bg px-3 py-2 text-[13px] text-muted">
            Dev reset link:{" "}
            <Link href={resetUrl} className="break-all font-medium text-accent hover:underline">
              {resetUrl}
            </Link>
          </p>
        ) : null}
        <Button type="submit" variant="accent" className="w-full" disabled={busy}>
          {busy ? "Working…" : "Send reset link"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        <Link href="/login" className="text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
