"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[PropOS]", error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-16">
      <div className="mb-8 inline-flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-ink text-white">
          <Building2 className="h-5 w-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-ink">PropOS</span>
      </div>
      <p className="text-[13px] font-medium text-muted">Something went wrong</p>
      <h1 className="mt-2 text-[1.75rem] font-semibold tracking-tight text-ink">
        We hit a snag
      </h1>
      <p className="mt-2 max-w-md text-center text-[15px] text-muted">
        The page failed to load. Try again — if it keeps happening, contact your workspace admin.
      </p>
      {error.digest ? (
        <p className="mt-3 font-mono text-[12px] text-muted-2">Ref {error.digest}</p>
      ) : null}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="accent" onClick={reset}>
          Try again
        </Button>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
          Go home
        </Link>
      </div>
    </div>
  );
}
