import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { EmptyState } from "@/components/ui/empty-state";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { buyerBookingsForUser } from "@/lib/buyer-data";
import { formatCurrency, formatDate } from "@/lib/format";

export default async function BuyerBookingPage() {
  const user = await requireSession();
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  const bookings = await buyerBookingsForUser({
    email: user.email,
    phone: dbUser?.phone,
    tenantId: user.tenantId,
  });

  const booking = bookings[0];

  if (!booking) {
    return (
      <>
        <PageHeader title="Your booking" />
        <EmptyState
          title="No booking on file"
          description="Once your unit is booked, agreement details will appear here."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Your booking" description={booking.project.name} />
      <PageSection title="Agreement details">
        <ListPanel className="p-5 sm:p-6">
        <DetailGrid
          items={[
            {
              label: "Status",
              value: <StatusBadge status={booking.status} kind="unit" />,
            },
            {
              label: "Unit",
              value: `${booking.unit.tower.name} · ${booking.unit.unitNumber}`,
            },
            { label: "Type", value: booking.unit.unitType ?? "—" },
            { label: "Agreement value", value: formatCurrency(booking.agreementValue) },
            { label: "Booking amount", value: formatCurrency(booking.bookingAmount) },
            { label: "Booked on", value: formatDate(booking.bookedAt) },
            { label: "Token", value: booking.tokenNumber ?? "—" },
          ]}
        />
        </ListPanel>
      </PageSection>
    </>
  );
}
