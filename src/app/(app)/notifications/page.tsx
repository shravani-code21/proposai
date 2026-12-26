import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { InboxList } from "./inbox-list";

export default async function NotificationsPage() {
  const { user } = await requireAppSession();
  const items = await prisma.notificationEvent.findMany({
    where: { userId: user.id, channel: "in_app" },
    orderBy: { createdAt: "desc" },
    take: 150,
    select: {
      id: true,
      type: true,
      title: true,
      body: true,
      href: true,
      readAt: true,
      createdAt: true,
    },
  });

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Everything PropOS has alerted you about, newest first."
        actions={
          <Link
            href="/settings/notifications"
            className="text-[13px] font-medium text-muted transition-colors hover:text-ink"
          >
            Preferences
          </Link>
        }
      />
      <InboxList
        initial={items.map((i) => ({
          ...i,
          readAt: i.readAt?.toISOString() ?? null,
          createdAt: i.createdAt.toISOString(),
        }))}
      />
    </>
  );
}
