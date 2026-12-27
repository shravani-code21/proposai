"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Reusable responsive sheet template:
 * - Mobile (<640px): rounded bottom sheet (max 92dvh) with drag handle & safe-area support
 * - Desktop (sm+): full-height right slide-over drawer
 * Handles Escape-to-close and background body scroll locking automatically.
 */
export function MobileSheet({
  open,
  onClose,
  title,
  subtitle,
  icon,
  headerSlot,
  footer,
  maxWidthClass = "sm:max-w-xl",
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  /** Optional sticky strip under header (e.g. tabs or search bar). */
  headerSlot?: React.ReactNode;
  /** Optional sticky footer rendered with safe-area bottom inset. */
  footer?: React.ReactNode;
  maxWidthClass?: string;
  className?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="Close panel"
        className="ios-fade-enter absolute inset-0 bg-ink/40 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <aside
        className={cn(
          "ios-sheet-enter relative z-10 flex h-[92dvh] max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-border bg-surface shadow-2xl sm:h-dvh sm:max-h-dvh sm:rounded-none sm:border-l sm:border-t-0",
          maxWidthClass,
          className,
        )}
      >
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border-strong sm:hidden"
        />

        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {icon ? <span className="shrink-0">{icon}</span> : null}
              <h2 className="truncate text-[15px] font-semibold leading-snug text-ink sm:text-base">
                {title}
              </h2>
            </div>
            {subtitle ? (
              <div className="mt-0.5 truncate text-xs text-muted">{subtitle}</div>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted hover:text-ink"
            aria-label="Close panel"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Sticky sub-header (tabs/search) */}
        {headerSlot ? <div className="shrink-0">{headerSlot}</div> : null}

        {/* Independently scrollable body */}
        <div className="mobile-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {children}
        </div>

        {/* Sticky safe-area footer */}
        {footer ? (
          <div className="pb-safe shrink-0 border-t border-border bg-surface/95 px-4 pt-3 backdrop-blur-sm sm:px-5 sm:pb-3.5">
            {footer}
          </div>
        ) : null}
      </aside>
    </div>
  );

  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
}
