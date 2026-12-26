"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ListPanel, PageSection } from "@/components/patterns/section";

export type CatalogRow = {
  provider: string;
  name: string;
  category: string;
  detail: string;
  setup: string;
  status: "connected" | "partial" | "needs_keys" | "ready_local";
  hint?: string;
  lastSyncAt?: string | null;
  lastError?: string | null;
};

function statusBadge(status: CatalogRow["status"]) {
  if (status === "connected") return <Badge tone="success">Connected</Badge>;
  if (status === "ready_local") return <Badge tone="accent">Ready</Badge>;
  if (status === "partial") return <Badge tone="warning">Partial</Badge>;
  return <Badge tone="neutral">Needs keys</Badge>;
}

export function IntegrationsBoard({
  catalog,
  webhooks,
  projects,
}: {
  catalog: CatalogRow[];
  webhooks: { meta: string; exotel: string };
  projects: { id: string; name: string }[];
}) {
  const [rows, setRows] = useState(catalog);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [feedBody, setFeedBody] = useState("");
  const [portal, setPortal] = useState<"99acres" | "magicbricks">("99acres");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const byCategory = useMemo(() => {
    const map = new Map<string, CatalogRow[]>();
    for (const row of rows) {
      const list = map.get(row.category) ?? [];
      list.push(row);
      map.set(row.category, list);
    }
    return [...map.entries()];
  }, [rows]);

  async function refresh() {
    const res = await fetch("/api/integrations/status");
    if (!res.ok) return;
    const data = (await res.json()) as { catalog: CatalogRow[] };
    setRows(data.catalog);
  }

  async function pullPortal() {
    if (!projectId) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/integrations/portals/pull", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        portal,
        projectId,
        feedBody: feedBody.trim() || undefined,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      created?: number;
      skipped?: number;
    } | null;
    setBusy(false);
    if (!res.ok) {
      setMessage(data?.error ?? "Pull failed");
      return;
    }
    setMessage(`Imported ${data?.created ?? 0} · skipped ${data?.skipped ?? 0}`);
    setFeedBody("");
    await refresh();
  }

  return (
    <>
      <PageSection
        title="Webhook endpoints"
        description="Point Meta and Exotel callbacks here (public HTTPS in production)."
      >
        <ListPanel>
          <div className="space-y-3 px-4 py-4 text-[13px]">
            <div>
              <p className="font-medium text-ink">Meta Lead Ads</p>
              <code className="mt-1 block break-all text-muted">{webhooks.meta}</code>
            </div>
            <div className="border-t border-border pt-3">
              <p className="font-medium text-ink">Exotel CDR</p>
              <code className="mt-1 block break-all text-muted">{webhooks.exotel}</code>
            </div>
          </div>
        </ListPanel>
      </PageSection>

      <PageSection
        title="Portal feed pull"
        description="Paste a CSV dump or configure PORTAL_*_FEED_URL, then pull into a project."
      >
        <ListPanel className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Portal</span>
              <Select
                value={portal}
                onChange={(e) => setPortal(e.target.value as "99acres" | "magicbricks")}
              >
                <option value="99acres">99acres</option>
                <option value="magicbricks">MagicBricks</option>
              </Select>
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Project</span>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <textarea
            className="min-h-[100px] w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted-2 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)]"
            placeholder={"name,phone,email\nPriya,+9198…,priya@…\nor phone|name|email"}
            value={feedBody}
            onChange={(e) => setFeedBody(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="accent" disabled={busy || !projectId} onClick={() => void pullPortal()}>
              {busy ? "Pulling…" : "Pull feed"}
            </Button>
            {message ? <p className="text-[13px] text-muted">{message}</p> : null}
          </div>
        </ListPanel>
      </PageSection>

      {byCategory.map(([category, items]) => (
        <PageSection key={category} title={category}>
          <ListPanel>
            {items.map((item, i) => (
              <div
                key={item.provider}
                className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between ${
                  i > 0 ? "border-t border-border" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-medium text-ink">{item.name}</h2>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">{item.detail}</p>
                  <p className="mt-1.5 font-mono text-[12px] text-muted-2">{item.setup}</p>
                  {item.hint ? (
                    <p className="mt-1 text-[12px] text-muted">{item.hint}</p>
                  ) : null}
                  {item.lastSyncAt ? (
                    <p className="mt-1 text-[12px] text-muted">
                      Last sync {new Date(item.lastSyncAt).toLocaleString()}
                    </p>
                  ) : null}
                  {item.lastError ? (
                    <p className="mt-1 text-[12px] text-danger">{item.lastError}</p>
                  ) : null}
                </div>
                <div className="shrink-0">{statusBadge(item.status)}</div>
              </div>
            ))}
          </ListPanel>
        </PageSection>
      ))}
    </>
  );
}
