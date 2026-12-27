import Link from "next/link";
import { Building2, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";

export const instant = false;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[1.08fr_1fr]">
      {/* Desktop Visual Hero Panel */}
      <div className="relative hidden overflow-hidden bg-[#0b1220] lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/login-hero.jpg"
          alt="Luxury residential apartment towers at dusk"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#080d1a]/95 via-[#0b1220]/45 to-[#0b1220]/50"
        />
        <div
          aria-hidden="true"
          className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl"
        />

        <div className="relative z-10">
          <Link href="/login" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/15 text-white backdrop-blur-md">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-semibold leading-none tracking-tight text-white">PropOS</p>
              <p className="mt-1 text-[12px] text-white/70">Real estate operating system</p>
            </div>
          </Link>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[12px] font-medium text-white/90 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Built for high-velocity sales teams
          </div>

          <h2 className="text-[2rem] font-semibold leading-[1.15] tracking-tight text-white xl:text-[2.35rem]">
            Every lead, call, follow-up, and booking in one calm workspace.
          </h2>

          <div className="grid gap-2.5 text-[13.5px] text-white/85">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-300" />
              <span>Multi-project inventory, unit holds &amp; cost sheets</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-300" />
              <span>Smart calling sheets, buckets &amp; timed follow-up alerts</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" />
              <span>Role-isolated access for admins, callers, CPs &amp; buyers</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2">
            {[
              { label: "Workspaces", value: "Multi-tenant" },
              { label: "Portals", value: "4 Role Views" },
              { label: "Security", value: "RBAC + Audit" },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 backdrop-blur-md"
              >
                <p className="text-[11px] text-white/65">{stat.label}</p>
                <p className="mt-0.5 text-[13px] font-semibold text-white">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Form Panel */}
      <div className="relative flex flex-col items-center justify-center px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))] sm:px-8 lg:px-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(17,17,16,0.045),transparent_70%)]"
        />

        <div className="relative w-full max-w-[440px] animate-fade-in">
          {/* Mobile Hero Strip */}
          <div className="relative mb-5 overflow-hidden rounded-2xl border border-border/80 bg-[#0b1220] lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/login-hero.jpg"
              alt="Luxury residential towers at dusk"
              className="h-32 w-full object-cover object-center opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080d1a]/90 via-[#0b1220]/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-2.5 p-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white backdrop-blur-md">
                <Building2 className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-[16px] font-semibold leading-none tracking-tight text-white">
                  PropOS
                </p>
                <p className="mt-0.5 text-[11.5px] text-white/75">
                  Real estate operating system
                </p>
              </div>
            </div>
          </div>

          <div className="panel border-border/90 p-6 shadow-[var(--shadow-md)] sm:p-8">
            {children}
          </div>

          <p className="mt-6 text-center text-xs text-muted">
            © 2026 PropOS AI · Encrypted session · Role-based workspace
          </p>
        </div>
      </div>
    </div>
  );
}
