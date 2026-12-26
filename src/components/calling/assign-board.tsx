"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/patterns/status-badge";
import { ListPanel } from "@/components/patterns/section";
import { cn } from "@/lib/utils";

export type AssignLead = {
  id: string;
  name: string;
  phone: string;
  projectId: string;
  projectName: string;
  stage: string;
  callStatus: string;
  source: string | null;
  assigneeName: string | null;
  assigneeId: string | null;
};

export function AssignBoard({
  leads,
  projects,
  callers,
}: {
  leads: AssignLead[];
  projects: { id: string; name: string }[];
  callers: { id: string; fullName: string }[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [assigneeFilter, setAssigneeFilter] = useState<"all" | "unassigned" | "mine">(
    "unassigned",
  );
  const [search, setSearch] = useState("");
  const [assignedToId, setAssignedToId] = useState(callers[0]?.id ?? "");
  const [createSheet, setCreateSheet] = useState(true);
  const [sheetName, setSheetName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return leads.filter((l) => {
      if (projectId && l.projectId !== projectId) return false;
      if (assigneeFilter === "unassigned" && l.assigneeId) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !l.name.toLowerCase().includes(q) &&
          !l.phone.includes(q) &&
          !(l.source ?? "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [leads, projectId, assigneeFilter, search]);

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((l) => selected.has(l.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filtered.forEach((l) => next.delete(l.id));
      } else {
        filtered.forEach((l) => next.add(l.id));
      }
      return next;
    });
  }

  async function assign() {
    if (selected.size === 0 || !assignedToId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await fetch("/api/leads/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadIds: Array.from(selected),
        assignedToId,
        createCallSheet: createSheet,
        callSheetName: sheetName || null,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      warning?: string | null;
      assigned?: number;
      assignee?: { fullName: string };
      sheet?: { id: string; name: string } | null;
    } | null;
    setBusy(false);
    if (!res.ok) {
      setError(data?.error ?? "Assign failed");
      return;
    }
    setSelected(new Set());
    setMessage(
      data?.warning ??
        `Assigned ${data?.assigned ?? 0} leads to ${data?.assignee?.fullName ?? "caller"}${
          data?.sheet ? ` · sheet “${data.sheet.name}” created` : ""
        }`,
    );
    if (data?.sheet?.id) {
      router.push(`/call-sheets/${data.sheet.id}`);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <ListPanel className="p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-muted">Project</span>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-muted">Show</span>
            <Select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value as typeof assigneeFilter)}
            >
              <option value="unassigned">Unassigned only</option>
              <option value="all">All leads</option>
            </Select>
          </label>
          <label className="block sm:col-span-2 lg:col-span-1">
            <span className="mb-1.5 block text-[13px] text-muted">Search</span>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, phone, source…"
            />
          </label>
          <div className="flex items-end">
            <p className="pb-2 text-[13px] text-muted">
              <span className="font-semibold text-ink">{selected.size}</span> selected ·{" "}
              {filtered.length} visible
            </p>
          </div>
        </div>
      </ListPanel>

      <ListPanel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[200px] flex-1">
            <span className="mb-1.5 block text-[13px] text-muted">Assign to telecaller</span>
            <Select value={assignedToId} onChange={(e) => setAssignedToId(e.target.value)}>
              {callers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </Select>
          </label>
          <label className="min-w-[220px] flex-1">
            <span className="mb-1.5 block text-[13px] text-muted">Call sheet name</span>
            <Input
              value={sheetName}
              onChange={(e) => setSheetName(e.target.value)}
              placeholder="Optional — auto if blank"
              disabled={!createSheet}
            />
          </label>
          <label className="flex items-center gap-2 pb-2.5 text-[13px]">
            <input
              type="checkbox"
              checked={createSheet}
              onChange={(e) => setCreateSheet(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <span className="text-muted">Also create call sheet</span>
          </label>
          <Button
            type="button"
            variant="accent"
            disabled={busy || selected.size === 0 || !assignedToId}
            onClick={() => void assign()}
          >
            {busy ? "Assigning…" : `Assign ${selected.size || ""}`.trim()}
          </Button>
        </div>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        {message ? <p className="mt-3 text-sm text-success">{message}</p> : null}
      </ListPanel>

      <ListPanel>
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleAllVisible}
            className="h-4 w-4 rounded border-border"
            aria-label="Select all visible"
          />
          <span className="text-[13px] font-medium text-ink">Select leads to assign</span>
        </div>
        <ul className="max-h-[520px] overflow-y-auto">
          {filtered.length === 0 ? (
            <li className="px-4 py-10 text-center text-sm text-muted">
              No leads match these filters.
            </li>
          ) : (
            filtered.map((lead, i) => {
              const checked = selected.has(lead.id);
              return (
                <li key={lead.id} className={i > 0 ? "border-t border-border" : undefined}>
                  <button
                    type="button"
                    onClick={() => toggle(lead.id)}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-bg/80",
                      checked && "bg-accent-soft/50",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      className="mt-1 h-4 w-4 rounded border-border"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[14px] font-medium text-ink">{lead.name}</p>
                        <StatusBadge status={lead.stage} kind="lead" />
                        <StatusBadge status={lead.callStatus} />
                      </div>
                      <p className="mt-1 text-[12px] text-muted">
                        {lead.phone} · {lead.projectName} · {lead.source ?? "No source"} ·{" "}
                        {lead.assigneeName ? `Assigned: ${lead.assigneeName}` : "Unassigned"}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </ListPanel>
    </div>
  );
}
