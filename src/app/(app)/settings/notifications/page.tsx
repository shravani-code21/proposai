import { PageHeader } from "@/components/patterns/page-header";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { parseNotificationChannels, parseNotificationPrefs } from "@/lib/notification-prefs";
import { SettingsTabs } from "../_components/settings-tabs";
import { NotificationsForm } from "./notifications-form";

export default async function NotificationSettingsPage() {
  const { user } = await requireAppSession();
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { notificationPrefs: true, notificationChannels: true },
  });

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Pick the alerts you want. They always show in the bell; channels below decide where else they go."
      />
      <SettingsTabs role={user.role} />
      <NotificationsForm
        role={user.role}
        initial={parseNotificationPrefs(dbUser?.notificationPrefs)}
        initialChannels={parseNotificationChannels(dbUser?.notificationChannels)}
      />
    </>
  );
}
