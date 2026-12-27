import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { isRole, type Role } from "@/lib/rbac";

export async function requireAppSession() {
  await connection();
  const session = await auth();
  if (!session?.user) redirect("/login");

  const role = session.user.role;
  if (!isRole(role)) redirect("/login");
  if (role === "BUYER") redirect("/buyer");
  if (role === "EXTERNAL_CP") redirect("/cp");

  const tenantId = session.user.tenantId;
  if (!tenantId) redirect("/login");

  return {
    session,
    user: {
      id: session.user.id,
      email: session.user.email ?? "",
      fullName: session.user.fullName,
      role: role as Role,
      tenantId,
    },
  };
}