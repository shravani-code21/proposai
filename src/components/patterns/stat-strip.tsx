import { cn } from "@/lib/utils";

export type StatItem = {
  label: string;
  value: string;
  hint?: string;
};

/** KPI strip — one surface, divider metrics (PropOS home mockup). */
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
        "panel mb-5 grid grid-cols-2 gap-4 px-4 py-4 sm:mb-8 sm:px-5 sm:py-5 md:grid-cols-4 md:gap-0",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="metric-cell md:px-5 first:md:pl-0 last:md:pr-0">
          <p className="text-[12px] text-muted sm:text-[13px]">{item.label}</p>
          <p className="mt-0.5 break-words text-[1.25rem] font-semibold tracking-tight text-ink tabular-nums sm:mt-1 sm:text-[1.65rem]">
            {item.value}
          </p>
          {item.hint ? <p className="mt-0.5 text-[11px] text-muted sm:text-xs">{item.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}
