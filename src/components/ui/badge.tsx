import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium tracking-[-0.005em] border",
  {
    variants: {
      tone: {
        neutral: "bg-bg text-muted border-border",
        accent: "bg-accent-soft text-accent-ink border-accent/20",
        /** @deprecated Use `accent` */
        gold: "bg-accent-soft text-accent-ink border-accent/20",
        success: "bg-success-bg text-success border-success/20",
        warning: "bg-warning-bg text-warning border-warning/25",
        danger: "bg-danger-bg text-danger border-danger/20",
        info: "bg-info-bg text-info border-info/20",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

const DOT_COLOR: Record<string, string> = {
  neutral: "bg-muted-2",
  accent: "bg-accent",
  gold: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
};

export function Badge({
  className,
  tone = "neutral",
  dot = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants> & { dot?: boolean }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_COLOR[tone ?? "neutral"])}
        />
      ) : null}
      {children}
    </span>
  );
}
