import * as React from "react";
import { cn } from "@/lib/utils";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-11 w-full rounded-lg border border-border bg-surface px-3 text-base text-ink shadow-[0_1px_2px_rgba(17,17,16,0.025)] transition-colors hover:border-border-strong focus-visible:border-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[rgba(17,17,16,0.06)] disabled:cursor-not-allowed disabled:bg-bg disabled:opacity-60 sm:h-9.5 sm:text-[13.5px]",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
