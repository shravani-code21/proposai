import Link from "next/link";
import { cn } from "@/lib/utils";

/** Quiet page section — one purpose, one heading. */
export function PageSection({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mb-8", className)}>
      {title || action ? (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-[13px] text-muted-2">{description}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Grouped list surface — default container for tables, shortcuts, rows. */
export function ListPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("panel-flush", className)}>
      {children}
    </div>
  );
}

export function ListRow({
  children,
  className,
  href,
}: {
  children: React.ReactNode;
  className?: string;
  href?: string;
}) {
  const base =
    "flex flex-col gap-1 px-4 py-3.5 transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] sm:flex-row sm:items-center sm:justify-between sm:gap-4";

  if (href) {
    return (
      <Link href={href} className={cn(base, "hover:bg-bg/80", className)}>
        {children}
      </Link>
    );
  }

  return <div className={cn(base, className)}>{children}</div>;
}

/** Key–value detail block without card chrome noise. */
export function DetailGrid({
  items,
  className,
}: {
  items: { label: string; value: React.ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-x-8 gap-y-4 sm:grid-cols-2", className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[13px] text-muted">{item.label}</dt>
          <dd className="mt-0.5 text-[15px] text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
