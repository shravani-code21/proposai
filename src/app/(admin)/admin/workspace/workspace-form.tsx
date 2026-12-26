"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function WorkspaceForm({
  initial,
}: {
  initial: {
    name: string;
    slug: string;
    supportEmail: string;
    gstin: string;
  };
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [supportEmail, setSupportEmail] = useState(initial.supportEmail);
  const [gstin, setGstin] = useState(initial.gstin);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    const res = await fetch("/api/admin/workspace", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, supportEmail, gstin }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Could not save workspace");
      return;
    }
    setMessage("Workspace saved");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">Workspace name</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">Slug</label>
        <Input value={initial.slug} readOnly />
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">Support email</label>
        <Input
          type="email"
          value={supportEmail}
          onChange={(e) => setSupportEmail(e.target.value)}
        />
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] text-muted">GSTIN</label>
        <Input value={gstin} onChange={(e) => setGstin(e.target.value)} />
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}
      <Button type="submit" variant="accent" disabled={busy}>
        {busy ? "Saving…" : "Save workspace"}
      </Button>
    </form>
  );
}
