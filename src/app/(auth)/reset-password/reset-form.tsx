"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not update password");
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/login"), 1200);
  }

  return (
    <>
      <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">
        Choose a new password
      </h1>
      <p className="mt-1.5 text-sm text-muted">Must be at least 8 characters.</p>
      {done ? (
        <p className="mt-6 text-sm text-success">Password updated. Redirecting to sign in…</p>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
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
            <Input
              id="password"
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="confirm" className="mb-1.5 block text-[13px] text-muted">
              Confirm password
            </label>
            <Input
              id="confirm"
              type="password"
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button type="submit" variant="accent" className="w-full" disabled={busy || !token}>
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
