import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { CallsClient } from "./calls-client";

export default async function CallsPage() {
  const { user } = await requireAppSession();

  const calls = await prisma.callLog.findMany({
    where: {
      projectLead: { tenantId: user.tenantId },
      ...(user.role === "TELECALLER" ? { userId: user.id } : {}),
    },
    orderBy: { calledAt: "desc" },
    take: 500,
    include: {
      user: true,
      projectLead: { include: { contact: true, project: true } },
    },
  });

  const unmasked = canViewUnmaskedPhone(user.role);

  return (
    <CallsClient
      role={user.role}
      calls={calls.map((c) => ({
        id: c.id,
        leadId: c.projectLeadId,
        contactName: c.projectLead.contact.fullName,
        phone: unmasked ? c.projectLead.contact.phone : maskPhone(c.projectLead.contact.phone),
        projectName: c.projectLead.project.name,
        userName: c.user.fullName,
        direction: c.direction,
        provider: c.provider ?? "NORMAL",
        outcome: c.outcome,
        durationSec: c.durationSec,
        recordingUrl: c.recordingUrl,
        calledAt: c.calledAt.toISOString(),
      }))}
    />
  );
}
