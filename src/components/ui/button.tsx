import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex touch-manipulation select-none items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-semibold tracking-[-0.01em] transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.97]",
  {
    variants: {
      variant: {
        primary: "bg-ink text-white hover:bg-ink-soft border border-ink shadow-[0_1px_2px_rgba(15,23,42,0.18)]",
        accent: "bg-accent text-white hover:bg-accent-hover border border-accent shadow-[0_2px_6px_rgba(37,99,235,0.25)]",
        /** @deprecated Use `accent` — kept for existing call sites */
        gold: "bg-accent text-white hover:bg-accent-hover border border-accent shadow-[0_2px_6px_rgba(37,99,235,0.25)]",
        outline:
          "bg-surface text-ink border border-border shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-border-strong hover:bg-bg",
        ghost: "bg-transparent text-ink hover:bg-bg-elevated",
        danger:
          "bg-danger-bg text-danger border border-danger/20 hover:bg-[#fecaca]",
      },
      size: {
        sm: "h-9 px-3 text-xs sm:h-8",
        md: "h-11 px-4 sm:h-10",
        lg: "h-12 px-5 text-[15px] sm:h-11",
        icon: "h-10 w-10 sm:h-9 sm:w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";

export { buttonVariants };
