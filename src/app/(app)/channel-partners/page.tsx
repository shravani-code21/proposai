import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { ChannelPartnersClient } from "./channel-partners-client";

export default async function ChannelPartnersPage() {
  const { user } = await requireAppSession();

  const partners = await prisma.channelPartner.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { firmName: "asc" },
    include: { _count: { select: { cpLeadLocks: true } } },
  });

  const unmasked = canViewUnmaskedPhone(user.role);

  return (
    <ChannelPartnersClient
      role={user.role}
      partners={partners.map((p) => ({
        id: p.id,
        firmName: p.firmName,
        contactPerson: p.contactPerson,
        phone: unmasked ? p.phone : maskPhone(p.phone),
        email: p.email,
        commissionRate: p.commissionRate,
        isActive: p.isActive,
        lockCount: p._count.cpLeadLocks,
      }))}
    />
  );
}