import type { Role } from "@/lib/rbac";

/** Prisma where-clause helpers so telecallers only see their own work. */
export function leadAssigneeScope(user: {
  id: string;
  role: Role | string;
  tenantId?: string | null;
}) {
  return {
    ...(user.tenantId ? { tenantId: user.tenantId } : {}),
    ...(user.role === "TELECALLER" ? { assignedToId: user.id } : {}),
  };
}

export function callSheetAssigneeScope(user: {
  id: string;
  role: Role | string;
  tenantId?: string | null;
}) {
  return {
    ...(user.tenantId ? { tenantId: user.tenantId } : {}),
    ...(user.role === "TELECALLER" ? { assignedToId: user.id } : {}),
  };
}

export function isManagerOpsRole(role: Role | string) {
  return (
    role === "SUPER_ADMIN" ||
    role === "DIRECTOR" ||
    role === "PROJECT_HEAD" ||
    role === "SALES_MANAGER"
  );
}
