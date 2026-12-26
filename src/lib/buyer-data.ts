import { prisma } from "@/lib/db";

export async function buyerBookingsForUser(user: {
  email: string;
  phone?: string | null;
  tenantId?: string | null;
}) {
  const contact = await prisma.contact.findFirst({
    where: {
      OR: [
        { email: user.email },
        ...(user.phone ? [{ phone: user.phone }] : []),
      ],
      ...(user.tenantId ? { tenantId: user.tenantId } : {}),
    },
  });

  if (!contact) return [];

  return prisma.booking.findMany({
    where: { contactId: contact.id },
    include: {
      project: true,
      unit: { include: { tower: true } },
      paymentSchedule: { orderBy: { dueDate: "asc" } },
    },
    orderBy: { bookedAt: "desc" },
  });
}