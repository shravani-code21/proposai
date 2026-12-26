"use client";

import { MobileSheet } from "@/components/patterns/mobile-sheet";

export function EntityDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <MobileSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={footer}
      maxWidthClass="sm:max-w-md"
      className={className}
    >
      {children}
    </MobileSheet>
  );
}
