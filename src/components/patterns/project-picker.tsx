"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Building2,
  Check,
  FileText,
  HelpCircle,
  LayoutGrid,
  List,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/patterns/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ListPanel } from "@/components/patterns/section";
import { cn } from "@/lib/utils";

export type ProjectCardData = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  status: string;
  projectType: string;
  towers: number;
  units: number;
  availableUnits?: number;
  bookedUnits?: number;
  heldUnits?: number;
  minPrice?: number | null;
  maxPrice?: number | null;
  leads: number;
  bookings: number;
  siteVisits?: number;
  callSheets?: number;
  assets?: number;
  faqs?: number;
  reraNumber?: string | null;
  possessionDate?: string | null;
};

function formatPrice(amount: number | null | undefined): string {
  if (!amount) return "On request";
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  return `₹${Math.round(amount / 100000)} L`;
}

export function ProjectPicker({
  projects,
  activeProjectId,
  compact = false,
  canCreate = false,
}: {
  projects: ProjectCardData[];
  activeProjectId: string | null;
  compact?: boolean;
  canCreate?: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<"list" | "grid">("list");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function selectProject(projectId: string) {
    setPendingId(projectId);
    try {
      const res = await fetch("/api/project/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      if (!res.ok) return false;
      startTransition(() => {
        router.refresh();
      });
      return true;
    } finally {
      setPendingId(null);
    }
  }

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {projects.map((p) => {
          const active = p.id === activeProjectId;
          return (
            <button
              key={p.id}
              type="button"
              disabled={pending}
              onClick={() => selectProject(p.id)}
              className={cn(
                "rounded-[10px] border px-3 py-1.5 text-[13px] font-medium transition-colors active:scale-[0.97]",
                active
                  ? "border-accent/25 bg-accent-soft text-accent-ink"
                  : "border-border bg-surface text-muted hover:border-border-strong hover:text-ink",
              )}
            >
              {p.name}
            </button>
          );
        })}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        title="No projects yet"
        description={
          canCreate
            ? "Add the first development so the team can start calling, visits, and bookings."
            : "Ask a manager, project head, director, or super admin to add a project."
        }
        action={
          canCreate ? (
            <Link href="/projects/new">
              <Button variant="accent" size="sm">
                Add project
              </Button>
            </Link>
          ) : null
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted">
          {projects.length} project{projects.length === 1 ? "" : "s"}
        </p>
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => setView("list")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
              view === "list" ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-ink",
            )}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setView("grid")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
              view === "grid" ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-ink",
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid
          </button>
        </div>
      </div>

      {view === "list" ? (
        <ListPanel>
          {projects.map((p, index) => {
            const active = p.id === activeProjectId;
            const selecting = pendingId === p.id;
            return (
              <div
                key={p.id}
                className={cn(
                  "flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between",
                  index > 0 && "border-t border-border",
                  active && "bg-accent-soft/40",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 max-w-full truncate text-[15px] font-semibold tracking-tight text-ink">
                      {p.name}
                    </h3>
                    <StatusBadge status={p.status} />
                    {active ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-accent">
                        <Check className="h-3 w-3" />
                        Active
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {[p.city, p.state].filter(Boolean).join(", ") || "—"}
                    </span>
                    <span>· {p.projectType}</span>
                    <span>· {p.towers} towers</span>
                    <span>· {p.units} units</span>
                    <span>· {p.leads} leads</span>
                    <span>· {p.bookings} bookings</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    type="button"
                    variant={active ? "outline" : "gold"}
                    size="sm"
                    disabled={selecting || (pending && !selecting)}
                    onClick={() => selectProject(p.id)}
                  >
                    {active ? "Selected" : selecting ? "Selecting…" : "Work on this"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={selecting || (pending && !selecting)}
                    onClick={() => {
                      void selectProject(p.id).then((ok) => {
                        if (ok) router.push(`/projects/${p.id}`);
                      });
                    }}
                  >
                    Open
                  </Button>
                </div>
              </div>
            );
          })}
        </ListPanel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const active = p.id === activeProjectId;
            const selecting = pendingId === p.id;
            const avail = p.availableUnits ?? 0;
            const booked = p.bookedUnits ?? 0;
            const held = p.heldUnits ?? 0;
            const soldPct = p.units > 0 ? Math.round(((booked + held) / p.units) * 100) : 0;

            return (
              <div
                key={p.id}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border bg-surface p-5 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]",
                  active
                    ? "border-accent/45 bg-accent-soft/25 ring-1 ring-accent/20 shadow-[0_4px_14px_rgba(37,99,235,0.08)]"
                    : "border-border hover:border-accent/30",
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="min-w-0 max-w-full truncate text-base font-semibold tracking-tight text-ink">
                          {p.name}
                        </h3>
                        {active ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                            <Check className="h-3 w-3" />
                            Active
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 truncate">
                          {[p.city, p.state].filter(Boolean).join(", ") || "Location not set"}
                        </span>
                        <span className="shrink-0">· {p.projectType}</span>
                      </p>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={p.status} />
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-bg/50 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">
                        Inventory: {avail} available / {p.units}
                      </span>
                      <span className="text-muted">{soldPct}% committed</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${soldPct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                      <span>
                        {booked} booked · {held} on hold · {p.towers} tower{p.towers === 1 ? "" : "s"}
                      </span>
                      <span className="font-medium text-ink">
                        {p.minPrice
                          ? `${formatPrice(p.minPrice)}${p.maxPrice && p.maxPrice !== p.minPrice ? ` – ${formatPrice(p.maxPrice)}` : ""}`
                          : "Price on request"}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                    <div className="rounded-xl border border-border bg-bg/40 px-2 py-2">
                      <p className="truncate text-[11px] text-muted">Leads</p>
                      <p className="mt-0.5 text-sm font-semibold text-ink">{p.leads}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-bg/40 px-2 py-2">
                      <p className="truncate text-[11px] text-muted">Bookings</p>
                      <p className="mt-0.5 text-sm font-semibold text-ink">{p.bookings}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-bg/40 px-2 py-2">
                      <p className="truncate text-[11px] text-muted">Visits</p>
                      <p className="mt-0.5 text-sm font-semibold text-ink">
                        {p.siteVisits ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-bg/40 px-2 py-2">
                      <p className="truncate text-[11px] text-muted">Sheets</p>
                      <p className="mt-0.5 text-sm font-semibold text-ink">
                        {p.callSheets ?? 0}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5" />
                      {p.assets ?? 0} docs
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <HelpCircle className="h-3.5 w-3.5" />
                      {p.faqs ?? 0} FAQs
                    </span>
                    {p.possessionDate ? (
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {p.possessionDate}
                      </span>
                    ) : null}
                    {p.reraNumber ? (
                      <span className="max-w-full truncate">RERA: {p.reraNumber}</span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={active ? "outline" : "gold"}
                      size="sm"
                      disabled={selecting || (pending && !selecting)}
                      onClick={() => selectProject(p.id)}
                    >
                      {active ? "Selected" : selecting ? "Selecting…" : "Work on this"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={selecting || (pending && !selecting)}
                      onClick={() => {
                        void selectProject(p.id).then((ok) => {
                          if (ok) router.push(`/projects/${p.id}`);
                        });
                      }}
                    >
                      Open
                    </Button>
                  </div>
                  <Link
                    href={`/projects/${p.id}/inventory`}
                    className="text-xs font-medium text-accent-ink hover:underline"
                  >
                    Inventory →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
