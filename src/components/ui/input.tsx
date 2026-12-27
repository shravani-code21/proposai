import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      "flex h-11 w-full rounded-[10px] border border-border bg-surface px-3 py-1 text-base text-ink shadow-[0_1px_2px_rgba(15,23,42,0.03)] placeholder:text-muted-2 transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:text-sm",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
