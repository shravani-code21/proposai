import { cn } from "@/lib/utils";

/**
 * Reusable mobile-friendly sticky action bar for sheets, forms, and toolbars.
 * Renders optional error/status feedback above balanced touch-friendly buttons.
 */
export function MobileActionBar({
  error,
  status,
  className,
  children,
}: {
  error?: string | null;
  status?: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {error ? (
        <p className="rounded-lg border border-danger/25 bg-danger-bg px-3 py-2 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
      {status ? (
        <p className="rounded-lg border border-success/25 bg-success-bg px-3 py-2 text-xs leading-snug text-success">
          {status}
        </p>
      ) : null}
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
