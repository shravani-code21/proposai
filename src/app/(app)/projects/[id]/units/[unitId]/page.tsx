import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { CostSheetForm } from "@/components/inventory/cost-sheet-form";
import { DecisionActions } from "@/components/inventory/decision-actions";
import { UnitHoldForm } from "@/components/inventory/unit-hold-form";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/format";
import { canApproveDiscount, canSellUnits, isManagerRole } from "@/lib/rbac";

const OPEN_HOLD = ["ACTIVE", "PENDING_APPROVAL"];

export default async function UnitDetailPage({
  params,
}: {
  params: Promise<{ id: string; unitId: string }>;
}) {
  const { id: projectId, unitId } = await params;
  const { user } = await requireAppSession();
  const manager = isManagerRole(user.role);
  const seller = canSellUnits(user.role);

  const unit = await prisma.unit.findFirst({
    where: { id: unitId, tower: { project: { id: projectId, tenantId: user.tenantId } } },
    include: {
      tower: { include: { project: true } },
      unitHolds: {
        where: { status: { in: OPEN_HOLD } },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { user: true, projectLead: { include: { contact: true } } },
      },
      bookings: {
        take: 5,
        orderBy: { bookedAt: "desc" },
        include: { contact: true },
      },
      costSheets: { take: 8, orderBy: { updatedAt: "desc" } },
    },
  });

  if (!unit) notFound();

  const leads = seller
    ? await prisma.projectLead.findMany({
        where: { projectId, tenantId: user.tenantId, stage: { notIn: ["BOOKED", "LOST"] } },
        include: { contact: { select: { fullName: true } } },
        orderBy: { updatedAt: "desc" },
        take: 300,
      })
    : [];
  const leadOptions = leads.map((l) => ({ id: l.id, name: `${l.contact.fullName} · ${l.stage.replace(/_/g, " ").toLowerCase()}` }));
  const sheetLeadIds = unit.costSheets.map((s) => s.projectLeadId).filter(Boolean) as string[];
  const sheetLeads = sheetLeadIds.length
    ? await prisma.projectLead.findMany({
        where: { id: { in: sheetLeadIds } },
        select: { id: true, contact: { select: { fullName: true } } },
      })
    : [];
  const leadName = new Map(sheetLeads.map((l) => [l.id, l.contact.fullName]));

  return (
    <>
      <PageHeader
        title={`${unit.tower.name} · ${unit.unitNumber}`}
        description={unit.tower.project.name}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge status={unit.status} kind="unit" />
            <Link
              href={`/projects/${projectId}/inventory`}
              className="text-[13px] font-medium text-muted transition-colors hover:text-ink"
            >
              Inventory
            </Link>
          </div>
        }
      />

      <PageSection title="Unit details">
        <ListPanel className="p-5 sm:p-6">
          <DetailGrid
            items={[
              { label: "Floor", value: unit.floor ?? "—" },
              { label: "Configuration", value: unit.unitType ?? "—" },
              { label: "Facing", value: unit.facing ?? "—" },
              { label: "Base price", value: formatCurrency(unit.basePrice) },
              {
                label: "Carpet area",
                value: unit.carpetArea != null ? `${unit.carpetArea} sq.ft` : "—",
              },
              {
                label: "Built-up area",
                value: unit.builtUpArea != null ? `${unit.builtUpArea} sq.ft` : "—",
              },
            ]}
          />
        </ListPanel>
      </PageSection>

      <div className="grid gap-6 lg:grid-cols-2">
        <PageSection title="Holds">
          <ListPanel>
            {unit.unitHolds.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No open holds.</p>
            ) : (
              unit.unitHolds.map((hold, i) => {
                const canRelease = manager || hold.userId === user.id;
                const pending = hold.status === "PENDING_APPROVAL";
                return (
                  <div
                    key={hold.id}
                    className={`flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] text-ink">
                        {hold.projectLead ? (
                          <Link href={`/leads/${hold.projectLead.id}`} className="hover:underline">
                            {hold.projectLead.contact.fullName}
                          </Link>
                        ) : (
                          (hold.reason ?? "Internal block")
                        )}
                      </p>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {hold.user.fullName} · until {formatDate(hold.expiresAt, "dd MMM, h:mm a")}
                      </p>
                      <div className="mt-1.5">
                        <StatusBadge status={hold.status} />
                      </div>
                    </div>
                    <DecisionActions
                      url={`/api/holds/${hold.id}`}
                      actions={[
                        ...(manager && pending
                          ? [
                              { id: "approve", label: "Approve", variant: "accent" as const, body: { action: "approve" } },
                              { id: "reject", label: "Reject", body: { action: "reject" }, note: "optional" as const },
                            ]
                          : []),
                        ...(manager && !pending
                          ? [{ id: "extend", label: "+24h", body: { action: "extend", hours: 24 } }]
                          : []),
                        ...(canRelease
                          ? [{ id: "release", label: "Release", variant: "ghost" as const, body: { action: "release" } }]
                          : []),
                      ]}
                    />
                  </div>
                );
              })
            )}
          </ListPanel>
          {seller && unit.status === "AVAILABLE" ? (
            <ListPanel className="mt-3 p-4 sm:p-5">
              <UnitHoldForm unitId={unit.id} leads={leadOptions} isManager={manager} />
            </ListPanel>
          ) : null}
        </PageSection>

        <PageSection title="Bookings">
          <ListPanel>
            {unit.bookings.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No bookings on this unit. Book from the lead page.
              </p>
            ) : (
              unit.bookings.map((b, i) => (
                <div
                  key={b.id}
                  className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 ${
                    i > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <div>
                    <p className="text-[14px] text-ink">{b.contact.fullName}</p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {b.tokenNumber ?? "—"} · {formatDate(b.bookedAt)}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))
            )}
          </ListPanel>
        </PageSection>
      </div>

      <PageSection title="Quotes" description="All-inclusive cost sheets for this unit.">
        <ListPanel>
          {unit.costSheets.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">No quotes yet.</p>
          ) : (
            unit.costSheets.map((cs, i) => (
              <div
                key={cs.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
              >
                <div className="min-w-0">
                  <p className="text-[14px] text-ink">{cs.name}</p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {cs.projectLeadId ? `${leadName.get(cs.projectLeadId) ?? "Lead"} · ` : ""}
                    {cs.discount ? `${formatCurrency(cs.discount)} off · ` : ""}
                    {formatDate(cs.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-[14px] font-medium text-ink">
                    {formatCurrency(cs.total)}
                  </span>
                  <StatusBadge status={cs.status} />
                  {cs.status === "PENDING_APPROVAL" && canApproveDiscount(user.role) ? (
                    <DecisionActions
                      url={`/api/cost-sheets/${cs.id}`}
                      actions={[
                        { id: "approve", label: "Approve", variant: "accent", body: { action: "approve" } },
                        { id: "reject", label: "Reject", body: { action: "reject" }, note: "optional" },
                      ]}
                    />
                  ) : null}
                </div>
              </div>
            ))
          )}
        </ListPanel>
        {seller ? (
          <ListPanel className="mt-3 p-4 sm:p-5">
            <CostSheetForm
              unitId={unit.id}
              basePrice={unit.basePrice}
              leads={leadOptions}
              canApprove={canApproveDiscount(user.role)}
            />
          </ListPanel>
        ) : null}
      </PageSection>
    </>
  );
}
