"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    setResetUrl(null);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
      resetUrl?: string;
    } | null;
    setBusy(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not start reset");
      return;
    }
    setMessage(data?.message ?? "If an account exists, a reset link is ready.");
    if (data?.resetUrl) setResetUrl(data.resetUrl);
  }

  return (
    <>
      <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">Reset password</h1>
      <p className="mt-1.5 text-sm text-muted">
        Enter your work email. We will prepare a one-hour reset link.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-[13px] text-muted">
            Email
          </label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {message ? <p className="text-sm text-success">{message}</p> : null}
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
