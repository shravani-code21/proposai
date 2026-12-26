import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/format";

type PayoutRow = { id: string; booking: string; amount: string; status: string; due: string };

export default async function CpPayoutsPage() {
  const user = await requireSession();
  const cp = await prisma.channelPartner.findFirst({
    where: { userId: user.id },
    include: {
      cpLeadLocks: {
        include: {
          projectLead: { include: { bookings: true } },
        },
      },
    },
  });

  const bookings = cp?.cpLeadLocks.flatMap((l) => l.projectLead.bookings) ?? [];
  const rate = cp?.commissionRate ?? 2;

  const rows: PayoutRow[] = bookings.map((b) => ({
    id: b.id,
    booking: `Token ${b.tokenNumber ?? b.id.slice(-6)}`,
    amount: formatCurrency(Math.round((b.agreementValue ?? 0) * (rate / 100))),
    status: b.status === "BOOKED" ? "APPROVED" : "PENDING",
    due: formatDate(b.bookedAt),
  }));

  const columns: Column<PayoutRow>[] = [
    { key: "booking", header: "Booking", render: (r) => r.booking },
    { key: "amount", header: "Commission", render: (r) => r.amount },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "due", header: "Eligible", render: (r) => r.due },
  ];

  return (
    <>
      <PageHeader title="Payouts" description="Commissions on confirmed bookings from your leads." />
      <PageSection title="Commission ledger">
        <DataTable columns={columns} rows={rows} emptyTitle="No payouts yet" />
      </PageSection>
    </>
  );
}