"use client";

import Link from "next/link";
import { ArrowRightLeft } from "lucide-react";

export function ActiveProjectBar({
  projectName,
}: {
  projectName: string | null;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div className="min-w-0">
        <p className="text-[13px] text-muted">Working on</p>
        <p className="truncate text-[15px] font-semibold tracking-tight text-ink">
          {projectName ?? "All projects"}
        </p>
      </div>
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-border-strong hover:bg-bg active:scale-[0.97]"
      >
        <ArrowRightLeft className="h-3.5 w-3.5 text-muted" />
        Switch
      </Link>
    </div>
  );
}
