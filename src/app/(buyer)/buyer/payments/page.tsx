import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { EmptyState } from "@/components/ui/empty-state";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { buyerBookingsForUser } from "@/lib/buyer-data";
import { formatCurrency, formatDate } from "@/lib/format";
import { PaymentsTable } from "./payments-table";

export default async function BuyerPaymentsPage() {
  const user = await requireSession();
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  const bookings = await buyerBookingsForUser({
    email: user.email,
    phone: dbUser?.phone,
    tenantId: user.tenantId,
  });

  const schedule = bookings[0]?.paymentSchedule ?? [];
  const rows = schedule.map((p) => ({
    id: p.id,
    milestone: p.milestone,
    dueDate: formatDate(p.dueDate),
    amount: formatCurrency(p.amount),
    status: p.status,
  }));

  return (
    <>
      <PageHeader title="Payment schedule" description="Milestones, due dates, and receipts." />
      {rows.length ? (
        <PageSection title="Milestones">
          <PaymentsTable rows={rows} />
        </PageSection>
      ) : (
        <EmptyState title="No payment schedule" description="Schedule will appear after token confirmation." />
      )}
    </>
  );
}