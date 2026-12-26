import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { StatusBadge } from "@/components/patterns/status-badge";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { buyerBookingsForUser } from "@/lib/buyer-data";
import { formatDate } from "@/lib/format";

export default async function BuyerHomePage() {
  const user = await requireSession();
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  const bookings = await buyerBookingsForUser({
    email: user.email,
    phone: dbUser?.phone,
    tenantId: user.tenantId,
  });

  const primary = bookings[0];

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.fullName.split(" ")[0]}`}
        description="Your booking and closure with the agency."
        actions={
          primary ? (
            <Link href="/buyer/booking">
              <Button variant="accent" size="sm">
                View booking
              </Button>
            </Link>
          ) : null
        }
      />
      {primary ? (
        <>
          <StatStrip
            items={[
              { label: "Project", value: primary.project.name },
              {
                label: "Unit",
                value: `${primary.unit.tower.name} · ${primary.unit.unitNumber}`,
              },
              { label: "Status", value: primary.status.replace(/_/g, " ") },
              { label: "Token", value: primary.tokenNumber ?? "—" },
            ]}
          />
          <PageSection title="Booking status">
            <ListPanel className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[15px] font-medium text-ink">{primary.project.name}</p>
                  <p className="mt-1 text-[13px] text-muted">
                    Booked on {formatDate(primary.bookedAt)} · Token {primary.tokenNumber ?? "—"}
                  </p>
                </div>
                <StatusBadge status={primary.status} kind="unit" />
              </div>
            </ListPanel>
          </PageSection>
        </>
      ) : (
        <ListPanel>
          <p className="px-6 py-12 text-center text-sm text-muted">
            No booking linked to your login yet. Contact the sales team to connect your unit.
          </p>
        </ListPanel>
      )}
    </>
  );
}
