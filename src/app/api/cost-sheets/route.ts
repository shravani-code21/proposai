import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { notifyRoles } from "@/lib/integrations/notify";
import { canApproveDiscount, canSellUnits } from "@/lib/rbac";
import { audit, findLeadForUser } from "@/lib/workflow";
import { costSheetTotal, MAX_DISCOUNT_SHARE } from "@/lib/cost-sheet";
const money = z.number().int().min(0).max(1_000_000_000);

const schema = z.object({
  unitId: z.string().min(1),
  projectLeadId: z.string().min(1).optional().nullable(),
  name: z.string().max(120).optional().nullable(),
  floorRise: money.default(0),
  parking: money.default(0),
  club: money.default(0),
  other: money.default(0),
  discount: money.default(0),
  gstRate: z.number().min(0).max(0.28).default(0.05),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId || !canSellUnits(user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const input = parsed.data;

  const unit = await prisma.unit.findFirst({
    where: { id: input.unitId, tower: { project: { tenantId: user.tenantId } } },
    include: { tower: { include: { project: { select: { id: true, name: true } } } } },
  });
  if (!unit) return notFound("Unit not found");
  if (!unit.basePrice) return badRequest("Set a base price on this unit first");
  if (input.discount > unit.basePrice * MAX_DISCOUNT_SHARE) {
    return badRequest("Discount cannot exceed 20% of the base price");
  }

  let lead: Awaited<ReturnType<typeof findLeadForUser>> = null;
  if (input.projectLeadId) {
    lead = await findLeadForUser(user, input.projectLeadId);
    if (!lead || lead.projectId !== unit.tower.projectId) return notFound("Lead not found");
  }

  const { subtotal, total } = costSheetTotal({ basePrice: unit.basePrice, ...input });
  const needsApproval = input.discount > 0 && !canApproveDiscount(user.role);
  const unitName = `${unit.tower.name} · ${unit.unitNumber}`;

  const sheet = await prisma.costSheet.create({
    data: {
      projectId: unit.tower.projectId,
      unitId: unit.id,
      projectLeadId: lead?.id ?? null,
      name: input.name?.trim() || `${unitName}${lead ? ` · ${lead.contact.fullName}` : ""}`,
      basePrice: unit.basePrice,
      floorRise: input.floorRise,
      parking: input.parking,
      club: input.club,
      other: input.other,
      discount: input.discount,
      gstRate: input.gstRate,
      total,
      breakdown: JSON.stringify({
        base: unit.basePrice,
        floorRise: input.floorRise,
        parking: input.parking,
        club: input.club,
        other: input.other,
        discount: input.discount,
        subtotal,
        gst: total - subtotal,
      }),
      status: needsApproval ? "PENDING_APPROVAL" : "APPROVED",
      createdById: user.id,
      ...(needsApproval ? {} : { decidedById: user.id, decidedAt: new Date() }),
    },
  });

  await audit(user, "cost_sheet", sheet.id, "CREATE", { unitId: unit.id, discount: input.discount, total });

  if (needsApproval) {
    await notifyRoles({
      tenantId: user.tenantId,
      roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD"],
      excludeUserIds: [user.id],
      type: "approvals",
      title: `Discount approval · ${unitName}`,
      body: `${user.fullName} offered ${formatCurrency(input.discount)} off${lead ? ` to ${lead.contact.fullName}` : ""} · total ${formatCurrency(total)}`,
      href: "/approvals",
    });
  }

  return NextResponse.json({ ok: true, sheet });
}
