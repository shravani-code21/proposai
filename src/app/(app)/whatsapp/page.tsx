import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { isManagerRole } from "@/lib/rbac";
import { WhatsAppInboxClient } from "./whatsapp-inbox-client";

export default async function WhatsAppPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  const { user } = await requireAppSession();
  const params = await searchParams;
  const manager = isManagerRole(user.role);

  const callers = manager
    ? await prisma.user.findMany({
        where: {
          tenantId: user.tenantId,
          isActive: true,
          role: {
            in: [
              "TELECALLER",
              "FIELD_SALES",
              "SALES_MANAGER",
              "PROJECT_HEAD",
              "DIRECTOR",
              "SUPER_ADMIN",
            ],
          },
        },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true },
      })
    : [];

  return (
    <WhatsAppInboxClient
      isManager={manager}
      callers={callers}
      initialLeadId={params.lead ?? null}
    />
  );
}
