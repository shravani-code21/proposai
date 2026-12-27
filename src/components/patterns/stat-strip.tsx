import Link from "next/link";
import { cn } from "@/lib/utils";

export type StatItem = {
  label: string;
  value: string;
  hint?: string;
  href?: string;
  icon?: React.ReactNode;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
};

const TONE_ICON_BG: Record<NonNullable<StatItem["tone"]>, string> = {
  default: "bg-bg-elevated text-ink-soft",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  danger: "bg-danger-bg text-danger",
};

const TONE_VALUE: Record<NonNullable<StatItem["tone"]>, string> = {
  default: "text-ink",
  accent: "text-ink",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

/** 4-card KPI grid — standardized padding, iOS staggered entrance, tighter mobile type scale. */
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
        "ios-stagger mb-4 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-3.5 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item) => {
        const tone = item.tone ?? "default";
        const content = (
          <div className="flex h-full flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-1.5">
              <p className="text-[11px] font-medium leading-snug text-muted sm:text-[12.5px]">
                {item.label}
              </p>
              {item.icon ? (
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8",
                    TONE_ICON_BG[tone],
                  )}
                >
                  {item.icon}
                </span>
              ) : null}
            </div>
            <div>
              <p
                className={cn(
                  "break-words text-[1.28rem] font-semibold leading-none tracking-tight tabular-nums sm:text-[1.7rem]",
                  TONE_VALUE[tone],
                )}
              >
                {item.value}
              </p>
              {item.hint ? (
                <p className="mt-1 truncate text-[10.5px] font-medium text-muted sm:mt-1.5 sm:text-[11.5px]">
                  {item.hint}
                </p>
              ) : null}
            </div>
          </div>
        );

        const cardCls = cn(
          "rounded-2xl border border-border bg-surface p-3 shadow-[var(--shadow-sm)] sm:p-4",
          item.href && "tap-card ios-press hover:border-accent/35",
        );

        return item.href ? (
          <Link key={item.label} href={item.href} className={cardCls}>
            {content}
          </Link>
        ) : (
          <div key={item.label} className={cardCls}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
