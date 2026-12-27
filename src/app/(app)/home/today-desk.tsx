import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type DeskAction = {
  label: string;
  value: string;
  href: string;
  hint: string;
  tone?: "default" | "warn" | "danger";
  badge?: string;
};

export function TodayDesk({ actions }: { actions: DeskAction[] }) {
  if (actions.length === 0) return null;

  return (
    <section className="mb-7 sm:mb-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Today on the desk</h2>
          <p className="text-[12.5px] text-muted sm:text-[13px]">
            Open the queue that needs a person, not a report.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
        {actions.map((action) => (
          <Link
            key={action.label}
            href={action.href}
            className={cn(
              "tap-card group flex flex-col justify-between rounded-2xl border bg-surface px-3.5 py-3.5 shadow-[var(--shadow-sm)] sm:px-4.5 sm:py-4",
              action.tone === "danger"
                ? "border-danger/30 bg-gradient-to-br from-danger-bg/55 to-surface hover:border-danger/50"
                : action.tone === "warn"
                  ? "border-warning/30 bg-gradient-to-br from-warning-bg/55 to-surface hover:border-warning/50"
                  : "border-border hover:border-accent/35 hover:bg-gradient-to-br hover:from-accent-soft/45 hover:to-surface",
            )}
          >
            <div className="flex items-start justify-between gap-1.5">
              <p className="text-[12px] font-medium leading-snug text-muted sm:text-[13px]">
                {action.label}
              </p>
              {action.badge ? (
                <Badge
                  tone={
                    action.tone === "danger"
                      ? "danger"
                      : action.tone === "warn"
                        ? "warning"
                        : "neutral"
                  }
                  className="shrink-0"
                >
                  {action.badge}
                </Badge>
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-2 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
              )}
            </div>
            <p
              className={cn(
                "mt-2 text-[1.45rem] font-semibold leading-none tracking-tight tabular-nums sm:text-[1.72rem]",
                action.tone === "danger"
                  ? "text-danger"
                  : action.tone === "warn"
                    ? "text-warning"
                    : "text-ink",
              )}
            >
              {action.value}
            </p>
            <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-muted sm:text-[12px]">
              {action.hint}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
