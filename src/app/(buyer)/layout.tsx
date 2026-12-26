import { redirect } from "next/navigation";
import { AppShell } from "@/components/patterns/app-shell";
import { buyerNav } from "@/lib/nav";
import { canAccessBuyer } from "@/lib/rbac";
import { requireSession } from "@/lib/session-user";

export default async function BuyerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  if (!canAccessBuyer(user.role)) {
    redirect("/");
  }

  return (
    <AppShell
      nav={buyerNav}
      portalLabel="Buyer portal"
      user={{ fullName: user.fullName, email: user.email, role: user.role }}
    >
      {children}
    </AppShell>
  );
}
