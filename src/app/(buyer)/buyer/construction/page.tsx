import { PageHeader } from "@/components/patterns/page-header";
import { ListPanel } from "@/components/patterns/section";
import { EmptyState } from "@/components/ui/empty-state";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { buyerBookingsForUser } from "@/lib/buyer-data";

export default async function BuyerConstructionPage() {
  const user = await requireSession();
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  const bookings = await buyerBookingsForUser({
    email: user.email,
    phone: dbUser?.phone,
    tenantId: user.tenantId,
  });
  const projectId = bookings[0]?.projectId;

  const updates = projectId
    ? await prisma.constructionUpdate.findMany({
        where: { projectId },
        orderBy: { sortOrder: "asc" },
      })
    : [];

  return (
    <>
      <PageHeader
        title="Construction update"
        description={
          bookings[0]
            ? `Site progress for ${bookings[0].project.name}.`
            : "Site progress for your booked project."
        }
      />
      {updates.length === 0 ? (
        <EmptyState
          title="No construction updates yet"
          description="Your developer will publish tower milestones here as work progresses."
        />
      ) : (
        <ListPanel>
          {updates.map((m, i) => (
            <div
              key={m.id}
              className={`px-4 py-4 ${i > 0 ? "border-t border-border" : ""}`}
            >
              <div className="flex justify-between gap-3 text-[14px]">
                <span className="font-medium text-ink">{m.label}</span>
                <span className="shrink-0 text-muted">{m.targetDate ?? "—"}</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.min(100, Math.max(0, m.percentComplete))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[12px] text-muted">{m.percentComplete}% complete</p>
            </div>
          ))}
        </ListPanel>
      )}
    </>
  );
}
