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

/** 4-card KPI grid — real bordered white cards on BOTH mobile (2x2) and desktop (4-col). */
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
        "mb-5 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-3.5 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item) => {
        const tone = item.tone ?? "default";
        const content = (
          <div className="flex h-full flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[12px] font-medium leading-snug text-muted sm:text-[13px]">
                {item.label}
              </p>
              {item.icon ? (
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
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
                  "break-words text-[1.45rem] font-semibold leading-none tracking-tight tabular-nums sm:text-[1.75rem]",
                  TONE_VALUE[tone],
                )}
              >
                {item.value}
              </p>
              {item.hint ? (
                <p className="mt-1.5 text-[11px] font-medium text-muted sm:text-[12px]">
                  {item.hint}
                </p>
              ) : null}
            </div>
          </div>
        );

        const cardCls = cn(
          "rounded-2xl border border-border bg-surface p-3.5 shadow-[var(--shadow-sm)] sm:p-4.5",
          item.href && "tap-card hover:border-accent/35",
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
