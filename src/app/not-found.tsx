import Link from "next/link";
import { Building2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4">
      <Link href="/" className="mb-10 inline-flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-ink text-white">
          <Building2 className="h-5 w-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-ink">PropOS</span>
      </Link>
      <p className="text-[13px] font-medium text-muted">404</p>
      <h1 className="mt-2 text-[1.75rem] font-semibold tracking-tight text-ink">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-center text-[15px] text-muted">
        This link is broken or the page was moved. Head back to your workspace.
      </p>
      <Link href="/" className={cn(buttonVariants({ variant: "gold" }), "mt-8")}>
        Go home
      </Link>
    </div>
  );
}
