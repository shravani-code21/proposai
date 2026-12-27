import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-col gap-3 border-b border-border/60 pb-4 sm:mb-7 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-5",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="mb-1.5 h-1 w-8 rounded-full bg-gradient-to-r from-accent to-info/70" aria-hidden="true" />
        <h1 className="text-[1.45rem] font-semibold leading-tight tracking-tight text-ink sm:text-[1.95rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-muted sm:mt-1.5 sm:text-[15px]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">{actions}</div>
      ) : null}
    </div>
  );
}
