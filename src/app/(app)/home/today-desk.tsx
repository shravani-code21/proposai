import Link from "next/link";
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
    <section className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Today on the desk</h2>
          <p className="text-[13px] text-muted">Open the queue that needs a person, not a report.</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {actions.map((action) => (
          <Link
            key={action.label}
            href={action.href}
            className={cn(
              "rounded-2xl border bg-surface px-3.5 py-3 transition-colors hover:border-border-strong hover:bg-bg/70 sm:px-4 sm:py-4",
              action.tone === "danger"
                ? "border-danger/30 bg-danger-bg/20"
                : action.tone === "warn"
                  ? "border-warning/30 bg-warning-bg/20"
                  : "border-border",
            )}
          >
            <div className="flex items-start justify-between gap-1.5">
              <p className="text-[12px] leading-snug text-muted sm:text-[13px]">{action.label}</p>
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
              ) : null}
            </div>
            <p
              className={cn(
                "mt-1 text-[1.4rem] font-semibold tracking-tight tabular-nums sm:text-[1.65rem]",
                action.tone === "danger"
                  ? "text-danger"
                  : action.tone === "warn"
                    ? "text-warning"
                    : "text-ink",
              )}
            >
              {action.value}
            </p>
            <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted sm:text-[12px]">
              {action.hint}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
