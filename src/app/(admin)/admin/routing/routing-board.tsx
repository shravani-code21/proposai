"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Rule = {
  id: string;
  name: string;
  slaMinutes: number;
  projectId: string | null;
  assignPool: string;
  description: string | null;
};

const POOL_LABEL: Record<string, string> = {
  TELECALLERS: "Telecallers",
  FIELD: "Field sales",
  MANAGERS: "Managers",
};

export function RoutingBoard({
  rules,
  projects,
}: {
  rules: Rule[];
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slaMinutes, setSlaMinutes] = useState("15");
  const [projectId, setProjectId] = useState("");
  const [assignPool, setAssignPool] = useState("TELECALLERS");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/routing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        slaMinutes: Number(slaMinutes) || 15,
        projectId: projectId || null,
        assignPool,
        description: description || null,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Could not save rule");
      return;
    }
    setName("");
    setDescription("");
    setSlaMinutes("15");
    router.refresh();
  }

  return (
    <>
      <PageSection title="Active rules">
        {rules.length === 0 ? (
          <ListPanel>
            <p className="px-4 py-10 text-center text-sm text-muted">
              No routing rules yet. Create one below.
            </p>
          </ListPanel>
        ) : (
          <ListPanel>
            {rules.map((rule, i) => {
              const projectName =
                projects.find((p) => p.id === rule.projectId)?.name ?? "All projects";
              return (
                <div
                  key={rule.id}
                  className={`px-4 py-4 ${i > 0 ? "border-t border-border" : ""}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-ink">{rule.name}</h3>
                    <p className="text-[13px] font-medium text-accent">
                      {rule.slaMinutes} min SLA
                    </p>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">
                    {POOL_LABEL[rule.assignPool] ?? rule.assignPool} · {projectName}
                    {rule.description ? ` · ${rule.description}` : ""}
                  </p>
                </div>
              );
            })}
          </ListPanel>
        )}
      </PageSection>

      <PageSection title="Add rule">
        <ListPanel className="p-5 sm:p-6">
          <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-[13px] text-muted">Rule name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="High-intent Meta lead"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] text-muted">SLA (minutes)</label>
              <Input
                type="number"
                min={1}
                value={slaMinutes}
                onChange={(e) => setSlaMinutes(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] text-muted">Assign to pool</label>
              <Select value={assignPool} onChange={(e) => setAssignPool(e.target.value)}>
                <option value="TELECALLERS">Telecallers</option>
                <option value="FIELD">Field sales</option>
                <option value="MANAGERS">Managers</option>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] text-muted">Project</label>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] text-muted">Notes</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional routing notes"
              />
            </div>
            {error ? (
              <p className="sm:col-span-2 text-sm text-danger">{error}</p>
            ) : null}
            <div className="sm:col-span-2">
              <Button type="submit" variant="accent" disabled={busy}>
                {busy ? "Saving…" : "Save rule"}
              </Button>
            </div>
          </form>
        </ListPanel>
      </PageSection>
    </>
  );
}
