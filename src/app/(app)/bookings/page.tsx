import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { BookingsClient } from "./bookings-client";

export default async function BookingsPage() {
  const { user } = await requireAppSession();

  const [bookings, projects] = await Promise.all([
    prisma.booking.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { bookedAt: "desc" },
      include: {
        contact: true,
        project: true,
        unit: { include: { tower: true } },
        salesExecutive: true,
      },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <BookingsClient
      role={user.role}
      projects={projects}
      bookings={bookings.map((b) => ({
        id: b.id,
        contactName: b.contact.fullName,
        projectId: b.projectId,
        projectName: b.project.name,
        unitId: b.unitId,
        unitLabel: `${b.unit.tower.name} ${b.unit.unitNumber}`,
        status: b.status,
        tokenNumber: b.tokenNumber,
        bookingAmount: b.bookingAmount,
        bookedAt: b.bookedAt.toISOString(),
        executiveName: b.salesExecutive?.fullName ?? null,
        cancelReason: b.cancelReason,
      }))}
    />
  );
}