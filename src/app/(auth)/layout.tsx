import Link from "next/link";
import { Building2 } from "lucide-react";

export const instant = false;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-bg px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(2rem+env(safe-area-inset-top))]">
      <div className="relative w-full max-w-md animate-fade-in">
        <div className="mb-8">
          <Link href="/login" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-ink text-white">
              <Building2 className="h-5 w-5" />
            </span>
            <div className="text-left">
              <p className="text-lg font-semibold leading-none tracking-tight text-ink">PropOS</p>
              <p className="mt-1 text-[12px] text-muted">Real estate OS</p>
            </div>
          </Link>
        </div>
        <div className="panel p-6 sm:p-8">{children}</div>
        <p className="mt-6 text-center text-xs text-muted">© 2026 PropOS AI</p>
      </div>
    </div>
  );
}
