import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex touch-manipulation select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13.5px] font-medium tracking-[-0.01em] transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:pointer-events-none disabled:opacity-45 cursor-pointer active:scale-[0.985]",
  {
    variants: {
      variant: {
        primary:
          "bg-ink text-white hover:bg-ink-soft border border-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(17,17,16,0.16)]",
        accent:
          "bg-ink text-white hover:bg-[#232320] border border-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(17,17,16,0.18)]",
        /** @deprecated Use `accent` — kept for existing call sites */
        gold:
          "bg-ink text-white hover:bg-[#232320] border border-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(17,17,16,0.18)]",
        brand:
          "bg-accent text-white hover:bg-accent-hover border border-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(29,78,216,0.25)]",
        outline:
          "bg-surface text-ink border border-border shadow-[0_1px_2px_rgba(17,17,16,0.03)] hover:border-border-strong hover:bg-bg",
        ghost: "bg-transparent text-ink-soft hover:bg-bg-elevated hover:text-ink",
        danger:
          "bg-danger-bg text-danger border border-danger/25 hover:bg-[#ffe4e6]",
      },
      size: {
        sm: "h-9 px-3 text-[12.5px] sm:h-8",
        md: "h-11 px-4 sm:h-9.5",
        lg: "h-12 px-5 text-[14.5px] sm:h-11",
        icon: "h-10 w-10 sm:h-8.5 sm:w-8.5",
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
