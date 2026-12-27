import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { SettingsTabs } from "../_components/settings-tabs";
import { SecurityForm } from "./security-form";

export default async function SecuritySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ firstLogin?: string }>;
}) {
  const { user } = await requireAppSession();
  const sp = await searchParams;

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordChangedAt: true, profileEditedAt: true, phone: true },
  });

  const needsPasswordChange = !dbUser?.passwordChangedAt;
  const profileIncomplete = !dbUser?.phone || !dbUser?.profileEditedAt;
  const formattedChangedAt = dbUser?.passwordChangedAt
    ? formatDate(dbUser.passwordChangedAt)
    : null;

  return (
    <>
      <PageHeader
        title="Security"
        description="Update your password and keep your account secure."
      />

      <SettingsTabs
        role={user.role}
        needsPasswordChange={needsPasswordChange}
        profileIncomplete={profileIncomplete}
      />

      {needsPasswordChange ? (
        <div className="mb-6 flex max-w-xl items-start gap-3 rounded-xl border border-warning/40 bg-warning-bg px-4 py-3.5 text-sm text-ink">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">
              {sp.firstLogin === "1"
                ? "Welcome! Please set your own password"
                : "Your password was set by an admin"}
            </p>
            <p className="text-[13px] text-muted">
              Update your temporary password now to keep your account safe.
            </p>
            {profileIncomplete ? (
              <p className="pt-1 text-[12px] text-muted">
                After that,{" "}
                <Link href="/settings/profile" className="font-medium text-accent hover:underline">
                  complete your profile
                </Link>{" "}
                to clear the setup reminder.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <PageSection title="Change password">
        <SecurityForm
          initialPasswordChangedAt={formattedChangedAt}
          isFirstLogin={needsPasswordChange || sp.firstLogin === "1"}
        />
      </PageSection>
    </>
  );
}
