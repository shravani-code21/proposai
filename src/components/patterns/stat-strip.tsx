import { cn } from "@/lib/utils";

export type StatItem = {
  label: string;
  value: string;
  hint?: string;
};

/** KPI strip — clean blue/Manrope single card on desktop, crisp 2x2 fintech grid on mobile. */
export function StatStrip({
  items,
  className,
}: {
  items: StatItem[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-5 grid grid-cols-2 gap-2.5 sm:mb-8 md:panel md:grid-cols-4 md:gap-0 md:px-5 md:py-5",
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-border bg-surface px-3.5 py-3 shadow-[var(--shadow-sm)] transition-colors hover:border-accent/25 md:metric-cell md:rounded-none md:border-0 md:bg-transparent md:px-5 md:py-0 md:shadow-none md:first:pl-0 md:last:pr-0"
        >
          <p className="text-[11.5px] font-medium text-muted sm:text-[13px]">{item.label}</p>
          <p className="mt-1 break-words text-[1.35rem] font-semibold leading-tight tracking-tight text-ink tabular-nums sm:text-[1.68rem]">
            {item.value}
          </p>
          {item.hint ? (
            <p className="mt-0.5 text-[11px] font-medium text-accent-ink/75 sm:text-xs sm:font-normal sm:text-muted">
              {item.hint}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
