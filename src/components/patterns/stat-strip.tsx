import { cn } from "@/lib/utils";

export type StatItem = {
  label: string;
  value: string;
  hint?: string;
};

/** Architectural KPI ledger strip — crisp single surface with hairline dividers. */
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
        "mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-border bg-border sm:mb-8 md:grid-cols-4",
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="bg-surface px-4 py-4 transition-colors hover:bg-[#fcfcfb] sm:px-5 sm:py-5"
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-2">
            {item.label}
          </p>
          <p className="mt-2 break-words text-[1.4rem] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums sm:text-[1.8rem]">
            {item.value}
          </p>
          {item.hint ? (
            <p className="mt-2 font-mono text-[11px] text-muted">{item.hint}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
