import { PageHeader } from "@/components/patterns/page-header";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { StatusBadge } from "@/components/patterns/status-badge";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { roleLabel } from "@/lib/rbac";
import { SettingsTabs } from "../_components/settings-tabs";
import { ProfileForm } from "./profile-form";

export default async function ProfileSettingsPage() {
  const { user } = await requireAppSession();

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      profileEditedAt: true,
      tenant: { select: { name: true } },
      _count: {
        select: {
          assignedLeads: true,
          callSheetsAssigned: true,
        },
      },
    },
  });

  const displayRole = roleLabel((dbUser?.role ?? user.role) as typeof user.role);

  return (
    <>
      <PageHeader
        title="Profile"
        description="Manage your personal details and view your account summary."
      />

      <SettingsTabs role={user.role} />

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

        <PageSection title="Account details">
          <ListPanel className="max-w-xl p-5 sm:p-6">
            <DetailGrid
              items={[
                {
                  label: "Status",
                  value: (
                    <StatusBadge status={dbUser?.isActive !== false ? "ACTIVE" : "INACTIVE"} />
                  ),
                },
                {
                  label: "Member since",
                  value: formatDate(dbUser?.createdAt),
                },
                {
                  label: "Assigned leads",
                  value: String(dbUser?._count.assignedLeads ?? 0),
                },
                {
                  label: "Assigned call sheets",
                  value: String(dbUser?._count.callSheetsAssigned ?? 0),
                },
              ]}
            />
          </ListPanel>
        </PageSection>
      </div>
    </>
  );
}
