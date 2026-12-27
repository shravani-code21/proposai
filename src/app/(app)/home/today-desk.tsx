import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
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
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
            Today on the desk
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-2">
            Actionable queues that need attention right now.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {actions.map((action) => (
          <Link
            key={action.label}
            href={action.href}
            className={cn(
              "group relative flex flex-col justify-between overflow-hidden rounded-[10px] border border-border bg-surface px-4 py-3.5 transition-all duration-150 hover:border-border-strong hover:bg-[#fcfcfb] sm:px-5 sm:py-4",
              action.tone === "danger" && "border-l-[3px] border-l-danger",
              action.tone === "warn" && "border-l-[3px] border-l-warning",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[12px] font-medium leading-snug text-muted">
                {action.label}
              </p>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-2 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" />
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <p
                className={cn(
                  "text-[1.45rem] font-semibold leading-none tracking-[-0.03em] tabular-nums sm:text-[1.7rem]",
                  action.tone === "danger"
                    ? "text-danger"
                    : action.tone === "warn"
                      ? "text-warning"
                      : "text-ink",
                )}
              >
                {action.value}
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
                  dot
                  className="shrink-0"
                >
                  {action.badge}
                </Badge>
              ) : null}
            </div>

            <p className="mt-2 line-clamp-2 text-[11.5px] leading-snug text-muted-2">
              {action.hint}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
