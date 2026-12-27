"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "default";
};

type ConfirmRequest = ConfirmOptions & {
  resolve: (value: boolean) => void;
};

const ConfirmContext = createContext<((opts: ConfirmOptions) => Promise<boolean>) | null>(null);

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used inside ConfirmProvider");
  }
  return ctx;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [req, setReq] = useState<ConfirmRequest | null>(null);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setReq({ ...opts, resolve });
    });
  }, []);

  const close = useCallback((value: boolean) => {
    setReq((prev) => {
      prev?.resolve(value);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!req) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [req, close]);

  const variant = req?.variant ?? "danger";
  const Icon =
    variant === "danger" ? ShieldAlert : variant === "warning" ? AlertTriangle : Info;
  const iconWrap =
    variant === "danger"
      ? "bg-danger-bg text-danger border-danger/20"
      : variant === "warning"
        ? "bg-warning-bg text-warning border-warning/25"
        : "bg-accent-soft text-accent border-accent/20";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {req ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby={req.description ? "confirm-dialog-desc" : undefined}
          className="fixed inset-0 z-[100] flex items-end justify-center p-3 sm:items-center sm:p-4"
        >
          <button
            type="button"
            aria-label="Close confirmation dialog"
            onClick={() => close(false)}
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px] transition-opacity"
          />
          <div className="animate-fade-in relative z-10 w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-2xl sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="flex items-start gap-3.5">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                  iconWrap,
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="confirm-dialog-title"
                  className="text-[16px] font-semibold tracking-tight text-ink"
                >
                  {req.title}
                </h2>
                {req.description ? (
                  <p id="confirm-dialog-desc" className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                    {req.description}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 w-full sm:h-9 sm:w-auto"
                onClick={() => close(false)}
              >
                {req.cancelLabel ?? "Cancel"}
              </Button>
              <Button
                type="button"
                variant={variant === "danger" ? "danger" : "accent"}
                size="sm"
                className={cn(
                  "h-10 w-full sm:h-9 sm:w-auto",
                  variant === "warning" && "bg-warning text-white hover:bg-warning/90",
                )}
                onClick={() => close(true)}
                autoFocus
              >
                {req.confirmLabel ?? "Confirm"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  );
}
