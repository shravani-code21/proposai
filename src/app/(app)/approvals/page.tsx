import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { DecisionActions } from "@/components/inventory/decision-actions";
import { EmptyState } from "@/components/ui/empty-state";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/format";
import { canApproveDiscount, isManagerRole } from "@/lib/rbac";

export default async function ApprovalsPage() {
  const { user } = await requireAppSession();
  const manager = isManagerRole(user.role);
  const discountApprover = canApproveDiscount(user.role);
  const tenantUnit = { tower: { project: { tenantId: user.tenantId } } };
  const holdInclude = {
    user: true,
    unit: { include: { tower: { include: { project: true } } } },
    projectLead: { include: { contact: true } },
  } as const;

  const [pendingHolds, activeHolds, pendingSheets, recentDecisions] = await Promise.all([
    prisma.unitHold.findMany({
      where: { status: "PENDING_APPROVAL", unit: tenantUnit, ...(manager ? {} : { userId: user.id }) },
      orderBy: { createdAt: "asc" },
      include: holdInclude,
    }),
    prisma.unitHold.findMany({
      where: { status: "ACTIVE", unit: tenantUnit, ...(manager ? {} : { userId: user.id }) },
      orderBy: { expiresAt: "asc" },
      take: 50,
      include: holdInclude,
    }),
    prisma.costSheet.findMany({
      where: {
        status: "PENDING_APPROVAL",
        project: { tenantId: user.tenantId },
        ...(discountApprover ? {} : { createdById: user.id }),
      },
      orderBy: { createdAt: "asc" },
      include: { project: true, unit: { include: { tower: true } } },
    }),
    prisma.auditLog.findMany({
      where: {
        tenantId: user.tenantId ?? undefined,
        entityType: { in: ["unit_hold", "cost_sheet"] },
        action: { in: ["APPROVE", "REJECT"] },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { user: { select: { fullName: true } } },
    }),
  ]);

  const creatorIds = [...new Set(pendingSheets.map((s) => s.createdById).filter(Boolean))] as string[];
  const creators = creatorIds.length
    ? await prisma.user.findMany({ where: { id: { in: creatorIds } }, select: { id: true, fullName: true } })
    : [];
  const creatorName = new Map(creators.map((c) => [c.id, c.fullName]));

  const holdRow = (hold: (typeof pendingHolds)[number], i: number, pending: boolean) => (
    <div
      key={hold.id}
      className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between ${
        i > 0 ? "border-t border-border" : ""
      }`}
    >
      <div className="min-w-0">
        <Link
          href={`/projects/${hold.unit.tower.projectId}/units/${hold.unitId}`}
          className="font-medium text-ink hover:text-accent"
        >
          {hold.unit.tower.project.name} · {hold.unit.tower.name} {hold.unit.unitNumber}
        </Link>
        <p className="mt-1 text-[13px] text-muted">
          {hold.projectLead ? (
            <Link href={`/leads/${hold.projectLeadId}`} className="hover:underline">
              {hold.projectLead.contact.fullName}
            </Link>
          ) : (
            "No lead"
          )}
          {" · "}
          {hold.user.fullName}
          {" · "}
          {pending
            ? `asked ${formatDate(hold.createdAt, "dd MMM, h:mm a")}`
            : `until ${formatDate(hold.expiresAt, "dd MMM, h:mm a")}`}
          {hold.reason ? ` · ${hold.reason}` : ""}
        </p>
      </div>
      <DecisionActions
        url={`/api/holds/${hold.id}`}
        actions={[
          ...(pending && manager
            ? [
                { id: "approve", label: "Approve", variant: "accent" as const, body: { action: "approve" } },
                { id: "reject", label: "Reject", body: { action: "reject" }, note: "optional" as const },
              ]
            : []),
          ...(!pending && manager
            ? [{ id: "extend", label: "+24h", body: { action: "extend", hours: 24 } }]
            : []),
          ...(manager || hold.userId === user.id
            ? [{ id: "release", label: pending ? "Withdraw" : "Release", variant: "ghost" as const, body: { action: "release" } }]
            : []),
        ]}
      />
    </div>
  );

  return (
    <>
      <PageHeader
        title="Approvals"
        description={
          manager
            ? "Hold requests and discounts waiting on you. Requesters are notified when you decide."
            : "Your hold requests and discounts awaiting a manager."
        }
      />

      <PageSection title={`Hold requests (${pendingHolds.length})`}>
        {pendingHolds.length === 0 ? (
          <EmptyState title="Nothing to approve" description="New hold requests from field sales land here." />
        ) : (
          <ListPanel>{pendingHolds.map((h, i) => holdRow(h, i, true))}</ListPanel>
        )}
      </PageSection>

      <PageSection title={`Discount approvals (${pendingSheets.length})`}>
        {pendingSheets.length === 0 ? (
          <EmptyState
            title="No discounts pending"
            description="Quotes with a discount from sales managers and field sales wait here for a project head or director."
          />
        ) : (
          <ListPanel>
            {pendingSheets.map((sheet, i) => (
              <div
                key={sheet.id}
                className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between ${
                  i > 0 ? "border-t border-border" : ""
                }`}
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">{sheet.name}</p>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {sheet.project.name}
                    {sheet.unit ? ` · ${sheet.unit.tower.name} ${sheet.unit.unitNumber}` : ""}
                    {sheet.createdById ? ` · by ${creatorName.get(sheet.createdById) ?? "—"}` : ""}
                  </p>
                  <p className="mt-1 text-[13px] text-ink">
                    {formatCurrency(sheet.discount)} off {formatCurrency(sheet.basePrice)} base ·{" "}
                    <span className="font-medium">{formatCurrency(sheet.total)}</span> total ·{" "}
                    {((sheet.discount / sheet.basePrice) * 100).toFixed(1)}%
                  </p>
                </div>
                {discountApprover ? (
                  <DecisionActions
                    url={`/api/cost-sheets/${sheet.id}`}
                    actions={[
                      { id: "approve", label: "Approve", variant: "accent", body: { action: "approve" } },
                      { id: "reject", label: "Reject", body: { action: "reject" }, note: "optional" },
                    ]}
                  />
                ) : (
                  <StatusBadge status={sheet.status} />
                )}
              </div>
            ))}
          </ListPanel>
        )}
      </PageSection>

      <PageSection title={`Active holds (${activeHolds.length})`} description="Auto-release when they expire.">
        {activeHolds.length === 0 ? (
          <EmptyState title="No active holds" description="Approved holds show here until they expire or convert." />
        ) : (
          <ListPanel>{activeHolds.map((h, i) => holdRow(h, i, false))}</ListPanel>
        )}
      </PageSection>

      {recentDecisions.length > 0 ? (
        <PageSection title="Recent decisions">
          <ListPanel>
            {recentDecisions.map((d, i) => (
              <div
                key={d.id}
                className={`flex justify-between gap-3 px-4 py-3 text-[13px] ${i > 0 ? "border-t border-border" : ""}`}
              >
                <span className="text-ink">
                  {d.user?.fullName ?? "System"} {d.action === "APPROVE" ? "approved" : "rejected"} a{" "}
                  {d.entityType === "unit_hold" ? "hold" : "discount"}
                </span>
                <span className="text-muted">{formatDate(d.createdAt, "dd MMM, h:mm a")}</span>
              </div>
            ))}
          </ListPanel>
        </PageSection>
      ) : null}
    </>
  );
}
