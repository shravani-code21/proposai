"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Folders } from "lucide-react";
import { cn } from "@/lib/utils";

export type ProjectOption = { id: string; name: string; city?: string | null };

export function ProjectSwitcher({
  activeProject,
  projects,
  compact = false,
}: {
  activeProject?: { id: string; name: string } | null;
  projects: ProjectOption[];
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function selectProject(projectId: string | null) {
    setBusy(true);
    try {
      if (projectId) {
        await fetch("/api/project/active", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId }),
        });
      } else {
        await fetch("/api/project/active", { method: "DELETE" });
      }
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const label = activeProject?.name ?? "All projects";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={busy}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Switch project"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl border border-border bg-bg text-left transition-colors",
          "hover:border-accent/30 hover:bg-accent-soft/40",
          open && "border-accent/40 bg-accent-soft/50",
          compact ? "justify-center px-2 py-2" : "px-2.5 py-2.5",
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Folders className="h-4 w-4" strokeWidth={1.85} />
        </span>
        {!compact ? (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] text-muted">Active project</p>
              <p className="truncate text-[13px] font-semibold text-ink">{label}</p>
            </div>
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-muted transition-transform duration-150",
                open && "rotate-180 text-accent",
              )}
            />
          </>
        ) : null}
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Projects"
          className={cn(
            "absolute left-0 right-0 z-[60] mt-1.5 overflow-hidden rounded-xl border border-border bg-white shadow-[0_12px_40px_rgba(10,10,10,0.14)] ring-1 ring-black/5",
            compact && "left-0 w-56",
          )}
        >
          <div className="border-b border-border bg-white px-3 py-2">
            <p className="text-[12px] font-medium text-muted">Switch project</p>
          </div>
          <ul className="max-h-64 overflow-y-auto bg-white py-1">
            <li>
              <button
                type="button"
                role="option"
                aria-selected={!activeProject}
                onClick={() => void selectProject(null)}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2.5 text-left text-[13px] transition-colors",
                  !activeProject
                    ? "bg-accent-soft text-accent-ink"
                    : "text-ink-soft hover:bg-bg",
                )}
              >
                <span className="min-w-0 flex-1 truncate font-medium">All projects</span>
                {!activeProject ? <Check className="h-3.5 w-3.5 text-accent" /> : null}
              </button>
            </li>
            {projects.map((p) => {
              const selected = activeProject?.id === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => void selectProject(p.id)}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-2.5 text-left text-[13px] transition-colors",
                      selected
                        ? "bg-accent-soft text-accent-ink"
                        : "text-ink-soft hover:bg-bg",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      {p.city ? (
                        <span className="block truncate text-[11px] text-muted">{p.city}</span>
                      ) : null}
                    </span>
                    {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-accent" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
