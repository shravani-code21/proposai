import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { ProfileForm } from "@/app/(app)/settings/profile/profile-form";
import { SecurityForm } from "@/app/(app)/settings/security/security-form";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { roleLabel } from "@/lib/rbac";
import { requireSession } from "@/lib/session-user";

export default async function BuyerSettingsPage() {
  const user = await requireSession();

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      fullName: true,
      email: true,
      phone: true,
      role: true,
      profileEditedAt: true,
      passwordChangedAt: true,
      tenant: { select: { name: true } },
    },
  });

  const displayRole = roleLabel((dbUser?.role ?? user.role) as typeof user.role);
  const formattedChangedAt = dbUser?.passwordChangedAt
    ? formatDate(dbUser.passwordChangedAt)
    : null;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your profile details and update your password."
      />

      <div className="space-y-8">
        <PageSection title="Personal information">
          <ProfileForm
            fullName={dbUser?.fullName ?? user.fullName}
            initialPhone={dbUser?.phone ?? null}
            email={dbUser?.email ?? user.email}
            roleLabel={displayRole}
            workspaceName={dbUser?.tenant?.name ?? "PropOS Workspace"}
            profileEditedAt={dbUser?.profileEditedAt?.toISOString() ?? null}
          />
        </PageSection>

        <PageSection title="Change password">
          <SecurityForm initialPasswordChangedAt={formattedChangedAt} />
        </PageSection>
      </div>
    </>
  );
}
