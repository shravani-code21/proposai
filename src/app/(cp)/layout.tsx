import { redirect } from "next/navigation";
import { AppShell } from "@/components/patterns/app-shell";
import { cpNav } from "@/lib/nav";
import { canAccessCp, canBrowseAllPortals } from "@/lib/rbac";
import { requireSession } from "@/lib/session-user";

export default async function CpLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  if (!canAccessCp(user.role) && !canBrowseAllPortals(user.role)) {
    redirect("/");
  }

  return (
    <AppShell
      nav={cpNav}
      portalLabel="Partner portal"
      user={{ fullName: user.fullName, email: user.email, role: user.role }}
    >
      {children}
    </AppShell>
  );
}
