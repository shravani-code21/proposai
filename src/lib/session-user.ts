import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isRole, type Role } from "@/lib/rbac";

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  tenantId: string | null;
};

export async function requireSession(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user?.email || !isRole(session.user.role)) {
    redirect("/login");
  }
  return {
    id: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role,
    tenantId: session.user.tenantId ?? null,
  };
}