import { redirect } from "next/navigation";
import { canAccessAdmin } from "@/lib/rbac";
import { extractAvatarFromPrefs } from "@/lib/avatar";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-user";
import { AdminShellWrapper } from "./admin-shell-wrapper";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  if (!canAccessAdmin(user.role)) {
    redirect("/");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordChangedAt: true, profileEditedAt: true, phone: true, preferences: true },
  });

  return (
    <AdminShellWrapper
      user={{
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        avatarUrl: extractAvatarFromPrefs(dbUser?.preferences),
      }}
      onboarding={{
        needsPasswordChange: !dbUser?.passwordChangedAt,
        profileIncomplete: !dbUser?.phone || !dbUser?.profileEditedAt,
      }}
    >
      {children}
    </AdminShellWrapper>
  );
}
