import { redirect } from "next/navigation";
import { canAccessAdmin } from "@/lib/rbac";
import { requireSession } from "@/lib/session-user";
import { AdminShellWrapper } from "./admin-shell-wrapper";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  if (!canAccessAdmin(user.role)) {
    redirect("/");
  }

  return (
    <AdminShellWrapper
      user={{ fullName: user.fullName, email: user.email, role: user.role }}
    >
      {children}
    </AdminShellWrapper>
  );
}
