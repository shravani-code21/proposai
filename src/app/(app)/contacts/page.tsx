import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { ContactsClient } from "./contacts-client";

export default async function ContactsPage() {
  const { user } = await requireAppSession();

  const contacts = await prisma.contact.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { projectLeads: true } } },
  });

  const unmasked = canViewUnmaskedPhone(user.role);

  return (
    <ContactsClient
      role={user.role}
      contacts={contacts.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        phone: unmasked ? c.phone : maskPhone(c.phone),
        email: c.email,
        city: c.city,
        source: c.source,
        leadCount: c._count.projectLeads,
        updatedAt: c.updatedAt.toISOString(),
      }))}
    />
  );
}