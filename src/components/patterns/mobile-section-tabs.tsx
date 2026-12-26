"use client";

import { cn } from "@/lib/utils";

export type SectionTabItem<T extends string = string> = {
  id: T;
  label: string;
  count?: number;
};

/**
 * Single-line, horizontally scrollable pill tab bar designed for mobile
 * (prevents awkward 2-line wrapping on 320px–380px screens).
 */
export function MobileSectionTabs<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: readonly SectionTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={cn(
              "inline-flex min-h-[34px] shrink-0 touch-manipulation items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] font-medium transition-colors",
              active
                ? "border-accent bg-accent text-white shadow-xs"
                : "border-border bg-bg/60 text-muted hover:bg-surface hover:text-ink",
            )}
          >
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[10px] tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-surface text-muted",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
