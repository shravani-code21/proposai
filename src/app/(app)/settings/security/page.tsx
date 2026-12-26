import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { SettingsTabs } from "../_components/settings-tabs";
import { SecurityForm } from "./security-form";

export default async function SecuritySettingsPage() {
  const { user } = await requireAppSession();

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordChangedAt: true },
  });

  const formattedChangedAt = dbUser?.passwordChangedAt
    ? formatDate(dbUser.passwordChangedAt)
    : null;

  return (
    <>
      <PageHeader
        title="Security"
        description="Update your password and keep your account secure."
      />

      <SettingsTabs role={user.role} />

      <PageSection title="Change password">
        <SecurityForm initialPasswordChangedAt={formattedChangedAt} />
      </PageSection>
    </>
  );
}
