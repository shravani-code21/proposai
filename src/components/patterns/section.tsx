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
    <section className={cn("mb-5 sm:mb-7", className)}>
      {title || action ? (
        <div className="mb-2.5 flex items-baseline justify-between gap-2.5 sm:mb-3 sm:gap-3">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[13.5px] font-semibold tracking-tight text-ink sm:text-[15px]">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-[11.5px] leading-snug text-muted sm:text-[13px]">
                {description}
              </p>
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
    "flex flex-col gap-1 px-3.5 py-3 transition-colors duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-3.5";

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
