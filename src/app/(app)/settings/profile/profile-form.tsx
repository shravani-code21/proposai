"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export function ProfileForm({
  fullName,
  initialPhone,
  email,
  roleLabel,
  workspaceName,
  profileEditedAt,
}: {
  fullName: string;
  initialPhone: string | null;
  email: string;
  roleLabel: string;
  workspaceName: string;
  profileEditedAt: string | null;
}) {
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isFirstSetup = !profileEditedAt;
  const lastEdited = profileEditedAt ? new Date(profileEditedAt) : null;
  const nextEditDate = lastEdited ? new Date(lastEdited.getTime() + COOLDOWN_MS) : null;
  const isLocked = nextEditDate ? nextEditDate.getTime() > new Date().getTime() : false;
  const normalizedPhone = phone.trim() || null;
  const isUnchanged = !isFirstSetup && normalizedPhone === (initialPhone?.trim() || null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked || isUnchanged) return;
    if (normalizedPhone && !/^\+?[\d\s\-()]{7,20}$/.test(normalizedPhone)) {
      setError("Enter a valid phone number (7–20 digits).");
      return;
    }
    setMessage(null);
    setError(null);

    setBusy(true);
    try {
      const res = await fetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalizedPhone }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not update profile.");
        return;
      }
      setMessage(
        isFirstSetup
          ? "Profile setup complete! Next phone edit will be available in 30 days."
          : "Phone number updated. Next profile edit will be available in 30 days.",
      );
      router.refresh();
    } catch {
      setError("Network error or timeout while saving profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5">
      <ListPanel className="space-y-4 p-5 sm:p-6">
        <div className="space-y-1.5">
          <label htmlFor="profile-fullName" className="block text-[13px] font-medium text-muted">
            Full name
          </label>
          <Input id="profile-fullName" value={fullName} disabled readOnly />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-email" className="block text-[13px] font-medium text-muted">
              Email
            </label>
            <Input id="profile-email" value={email} disabled readOnly />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-role" className="block text-[13px] font-medium text-muted">
              Role
            </label>
            <Input id="profile-role" value={roleLabel} disabled readOnly />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="profile-workspace" className="block text-[13px] font-medium text-muted">
            Workspace
          </label>
          <Input id="profile-workspace" value={workspaceName} disabled readOnly />
          <p className="text-[12px] text-muted">
            Name, email, role, and workspace are managed by your admin and cannot be changed here.
          </p>
        </div>

        <div className="space-y-1.5 border-t border-border pt-4">
          <label htmlFor="profile-phone" className="block text-[13px] font-medium text-ink">
            Phone number
          </label>
          <Input
            id="profile-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            maxLength={32}
            disabled={isLocked || busy}
          />
          <p className="text-[12px] text-muted" suppressHydrationWarning>
            {isLocked && nextEditDate
              ? `Profile can only be edited once every 30 days. Next edit available on ${nextEditDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`
              : "You can update your phone number once every 30 days. Used for click-to-call and urgent WhatsApp alerts."}
          </p>
        </div>
      </ListPanel>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}

      <div className="flex items-center gap-2">
        <Button type="submit" variant="accent" disabled={busy || isLocked || isUnchanged}>
          {busy ? "Saving…" : isFirstSetup ? "Confirm & complete profile" : "Save phone number"}
        </Button>
      </div>
    </form>
  );
}
