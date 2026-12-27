import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { PageHeader } from "@/components/patterns/page-header";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { StatusBadge } from "@/components/patterns/status-badge";
import { requireAppSession } from "@/lib/app-session";
import { extractAvatarFromPrefs } from "@/lib/avatar";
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
      passwordChangedAt: true,
      profileEditedAt: true,
      preferences: true,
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
  const needsPasswordChange = !dbUser?.passwordChangedAt;
  const profileIncomplete = !dbUser?.phone || !dbUser?.profileEditedAt;
  const avatarUrl = extractAvatarFromPrefs(dbUser?.preferences);

  return (
    <>
      <PageHeader
        title="Profile"
        description="Manage your personal details and view your account summary."
      />

      <SettingsTabs
        role={user.role}
        profileIncomplete={profileIncomplete}
        needsPasswordChange={needsPasswordChange}
      />

      {profileIncomplete ? (
        <div className="mb-6 flex max-w-xl items-start gap-3 rounded-xl border border-warning/40 bg-warning-bg px-4 py-3.5 text-sm text-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">Profile incomplete — finish setting up your account</p>
            <p className="text-[13px] text-muted">
              Review and save your phone number below so your team can reach you for click-to-call and alerts.
              {needsPasswordChange ? (
                <>
                  {" "}
                  Also{" "}
                  <Link href="/settings/security?firstLogin=1" className="font-medium text-accent hover:underline">
                    update your temporary password
                  </Link>
                  .
                </>
              ) : null}
            </p>
          </div>
        </div>
      ) : null}

      <div className="space-y-8">
        <PageSection title="Avatar">
          <ListPanel className="max-w-xl p-5 sm:p-6">
            <AvatarUploader
              name={dbUser?.fullName ?? user.fullName}
              initialAvatarUrl={avatarUrl}
            />
          </ListPanel>
        </PageSection>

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
