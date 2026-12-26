"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { iconForHref } from "@/lib/nav-icons";

type SearchItem = {
  id: string;
  label: string;
  href: string;
  group: string;
};

export function CommandSearch({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: SearchItem[];
}) {
  const [q, setQ] = useState("");
  const router = useRouter();

  const handleClose = useCallback(() => {
    setQ("");
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) handleClose();
      }
      if (e.key === "Escape" && open) handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleClose]);

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return items.slice(0, 12);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(query) ||
          i.group.toLowerCase().includes(query),
      )
      .slice(0, 20);
  }, [items, q]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/40 px-3 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-[2px] sm:px-4 sm:pt-[12vh]">
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close search"
        onClick={handleClose}
      />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-md)] animate-fade-in">
        <div className="relative flex items-center border-b border-border">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search leads, units, bookings…"
            className="h-12 rounded-none border-0 pl-11 pr-12 text-base focus-visible:ring-0 sm:h-14 sm:text-[15px]"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close search"
            className="absolute right-2 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="mobile-scroll max-h-[55dvh] overflow-y-auto p-2 sm:max-h-80">
          {results.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted">No matches</li>
          ) : (
            results.map((item) => {
              const Icon = iconForHref(
                item.group === "Leads"
                  ? "/leads"
                  : item.group === "Units"
                    ? "/projects"
                    : "/bookings",
              );
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-accent-soft"
                    onClick={() => {
                      handleClose();
                      router.push(item.href);
                    }}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-bg text-muted">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">
                      {item.label}
                    </span>
                    <span className="text-[12px] text-muted">{item.group}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
