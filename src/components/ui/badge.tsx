import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium tracking-normal border",
  {
    variants: {
      tone: {
        neutral: "bg-bg text-muted border-border",
        accent: "bg-accent-soft text-accent-ink border-accent/15",
        /** @deprecated Use `accent` */
        gold: "bg-accent-soft text-accent-ink border-accent/15",
        success: "bg-success-bg text-success border-success/15",
        warning: "bg-warning-bg text-warning border-warning/15",
        danger: "bg-danger-bg text-danger border-danger/15",
        info: "bg-info-bg text-info border-info/15",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
