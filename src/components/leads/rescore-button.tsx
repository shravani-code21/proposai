"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function RescoreButton({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => {
          void (async () => {
            setBusy(true);
            setLabel(null);
            const res = await fetch(`/api/leads/${leadId}/score`, { method: "POST" });
            const data = (await res.json().catch(() => null)) as {
              aiScore?: number;
              error?: string;
            } | null;
            setBusy(false);
            if (!res.ok) {
              setLabel(data?.error ?? "Failed");
              return;
            }
            setLabel(`Score ${data?.aiScore ?? "—"}`);
            router.refresh();
          })();
        }}
      >
        {busy ? "Scoring…" : "Recompute AI score"}
      </Button>
      {label ? <span className="text-[12px] text-muted">{label}</span> : null}
    </div>
  );
}
