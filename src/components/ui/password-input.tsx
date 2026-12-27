"use client";

import * as React from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { evaluatePassword } from "@/lib/validation";
import { cn } from "@/lib/utils";

export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">
>(({ className, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={visible ? "text" : "password"}
        className={cn("pr-11", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        tabIndex={0}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-ring)]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";

export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const { checks, score, label } = evaluatePassword(password);
  const barColor =
    score <= 2
      ? "bg-danger"
      : score === 3
        ? "bg-warning"
        : score === 4
          ? "bg-accent"
          : "bg-success";
  const textColor =
    score <= 2
      ? "text-danger"
      : score === 3
        ? "text-warning"
        : score === 4
          ? "text-accent"
          : "text-success";

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-border bg-bg/60 p-3">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-muted">Password strength</span>
        <span className={cn("font-semibold", textColor)}>{label}</span>
      </div>
      <div className="grid grid-cols-5 gap-1" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={cn(
              "h-1.5 rounded-full transition-colors",
              i <= score ? barColor : "bg-border",
            )}
          />
        ))}
      </div>
      <ul className="grid gap-1 text-[12px] sm:grid-cols-2">
        {checks.map((c) => (
          <li
            key={c.id}
            className={cn("flex items-center gap-1.5", c.passed ? "text-success" : "text-muted")}
          >
            {c.passed ? (
              <Check className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <X className="h-3.5 w-3.5 shrink-0 opacity-60" />
            )}
            <span>{c.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
