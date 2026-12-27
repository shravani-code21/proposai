import { PageHeader } from "@/components/patterns/page-header";
import { extractAvatarFromPrefs } from "@/lib/avatar";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { canManageUsers, ROLES } from "@/lib/rbac";
import { InviteUserForm } from "./invite-user-form";
import { UsersTable } from "./users-table";

export default async function AdminUsersPage() {
  const user = await requireSession();
  const users = await prisma.user.findMany({
    where: user.tenantId ? { tenantId: user.tenantId } : {},
    orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      phone: true,
      isActive: true,
      passwordChangedAt: true,
      profileEditedAt: true,
      preferences: true,
    },
  });
  const rows = users.map(({ preferences, ...u }) => ({
    ...u,
    avatarUrl: extractAvatarFromPrefs(preferences),
  }));
  const canManage = canManageUsers(user.role);
  const assignableRoles = ROLES.filter((r) => r !== "SUPER_ADMIN" || user.role === "SUPER_ADMIN");

  return (
    <>
      <PageHeader
        title="Users & roles"
        description={
          canManage
            ? "Invite teammates, change roles and switch off access. Changes apply within two minutes."
            : "Workspace access, telecallers and partner logins. Directors and super admins can make changes."
        }
      />
      {canManage ? (
        <div className="mb-4">
          <InviteUserForm roles={assignableRoles} />
        </div>
      ) : null}
      <UsersTable
        rows={rows}
        viewerRole={user.role}
        viewerId={user.id}
        assignableRoles={assignableRoles}
      />
    </>
  );
}
