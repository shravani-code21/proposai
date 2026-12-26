"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendJson } from "@/lib/client-api";

type Action = {
  id: string;
  label: string;
  variant?: "accent" | "outline" | "ghost" | "danger";
  body: Record<string, unknown>;
  /** Ask for a note before submitting; `required` blocks empty notes. */
  note?: "optional" | "required";
  notePlaceholder?: string;
  noteKey?: string;
};

/** Inline action buttons that PATCH a record, with an optional note prompt. */
export function DecisionActions({ url, actions }: { url: string; actions: Action[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: Action, text?: string) {
    setBusy(true);
    setError(null);
    const body = { ...action.body, ...(text ? { [action.noteKey ?? "note"]: text } : {}) };
    const res = await sendJson(url, "PATCH", body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setPending(null);
    setNote("");
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-1.5">
        {actions.map((a) => (
          <Button
            key={a.id}
            type="button"
            size="sm"
            variant={pending?.id === a.id ? "accent" : (a.variant ?? "outline")}
            disabled={busy}
            onClick={() => {
              setError(null);
              if (a.note) {
                setPending(pending?.id === a.id ? null : a);
                setNote("");
              } else {
                void run(a);
              }
            }}
          >
            {a.label}
          </Button>
        ))}
      </div>
      {pending ? (
        <div className="flex w-full min-w-[16rem] gap-1.5">
          <Input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={pending.notePlaceholder ?? (pending.note === "required" ? "Reason" : "Note (optional)")}
            className="h-8 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={busy || (pending.note === "required" && note.trim().length < 3)}
            onClick={() => void run(pending, note.trim() || undefined)}
          >
            {busy ? "…" : "Confirm"}
          </Button>
        </div>
      ) : null}
      {error ? <p className="text-[12px] text-danger">{error}</p> : null}
    </div>
  );
}
