"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageSection } from "@/components/patterns/section";
import type { DuplicateContactInfo } from "@/lib/duplicate-leads";

export function DuplicatesPanel({
  duplicates,
}: {
  duplicates: DuplicateContactInfo[];
}) {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [resolvedIds, setResolvedIds] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const visible = duplicates.filter((d) => !resolvedIds[d.contactId]);

  async function resolveDuplicate(
    contactId: string,
    keepUserId: string,
    keepLeadId: string,
    callerName: string,
  ) {
    const key = `${contactId}:${keepUserId}:${keepLeadId}`;
    setBusyKey(key);
    setError(null);
    try {
      const res = await fetch("/api/leads/duplicates/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId, keepUserId, keepLeadId }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!res.ok) {
        setError(data?.error ?? "Could not resolve duplicate caller assignment.");
        setBusyKey(null);
        return;
      }
      setResolvedIds((prev) => ({ ...prev, [contactId]: callerName }));
      router.refresh();
    } catch {
      setError("Network error while resolving duplicate caller.");
    } finally {
      setBusyKey(null);
    }
  }

  if (duplicates.length === 0) {
    return null;
  }

  return (
    <PageSection
      title={`Duplicate active callers (${visible.length})`}
      description="Contacts currently active with more than one caller across sheets or open leads. Keep one owner and release the rest."
    >
      {error ? (
        <p className="mb-3 rounded-xl border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <div className="panel px-4 py-4 text-sm text-success">
          All duplicate caller conflicts on this view have been resolved.
        </div>
      ) : (
        <div className="panel-flush divide-y divide-border">
          {visible.map((dup) => (
            <div key={dup.contactId} className="px-4 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold text-ink">
                    {dup.fullName}
                  </span>
                  <span className="text-[13px] tabular-nums text-muted">
                    {dup.phone}
                  </span>
                  <Badge tone="danger">{dup.distinctCallers} callers</Badge>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {dup.touches.map((touch) => {
                  const key = `${dup.contactId}:${touch.userId}:${touch.leadId}`;
                  const isBusy = busyKey === key;
                  const anyBusyForContact = busyKey?.startsWith(`${dup.contactId}:`) ?? false;

                  return (
                    <div
                      key={`${touch.userId}:${touch.projectId}:${touch.sheetId ?? touch.leadId}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-bg/60 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {touch.fullName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {touch.projectName}
                        </p>
                        <p className="mt-1 truncate text-xs">
                          {touch.sheetId && touch.sheetName ? (
                            <Link
                              href={`/call-sheets/${touch.sheetId}`}
                              className="text-accent-ink hover:underline"
                            >
                              Sheet: {touch.sheetName}
                            </Link>
                          ) : (
                            <Link
                              href={`/leads/${touch.leadId}`}
                              className="text-accent-ink hover:underline"
                            >
                              Direct lead assignment
                            </Link>
                          )}
                        </p>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={anyBusyForContact}
                        onClick={() =>
                          resolveDuplicate(
                            dup.contactId,
                            touch.userId,
                            touch.leadId,
                            touch.fullName,
                          )
                        }
                      >
                        {isBusy ? "Keeping…" : `Keep with ${touch.fullName}`}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageSection>
  );
}
