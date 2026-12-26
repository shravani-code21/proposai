import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { notifyRoles } from "@/lib/integrations/notify";
import { canSellUnits, isManagerRole, MANAGER_ROLES } from "@/lib/rbac";
import { advancedStage, audit, findLeadForUser } from "@/lib/workflow";

const schema = z.object({
  unitId: z.string().min(1),
  projectLeadId: z.string().min(1),
  bookingAmount: z.number().int().min(1).max(1_000_000_000),
  agreementValue: z.number().int().min(1).max(10_000_000_000).optional().nullable(),
  costSheetId: z.string().min(1).optional().nullable(),
  tokenNumber: z.string().max(40).optional().nullable(),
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
    include: { tower: { include: { project: { select: { id: true, name: true, slug: true } } } } },
  });
  if (!unit) return notFound("Unit not found");

  const lead = await findLeadForUser(user, input.projectLeadId);
  if (!lead || lead.projectId !== unit.tower.projectId) return notFound("Lead not found");

  const activeHolds = await prisma.unitHold.findMany({
    where: { unitId: unit.id, status: "ACTIVE" },
  });
  if (unit.status === "ON_HOLD") {
    const ours = activeHolds.some(
      (h) => h.projectLeadId === lead.id || h.userId === user.id || isManagerRole(user.role),
    );
    if (!ours) {
      return NextResponse.json(
        { error: "Unit is held for someone else. Ask the holder or a manager to release it." },
        { status: 409 },
      );
    }
  } else if (unit.status !== "AVAILABLE") {
    return NextResponse.json(
      { error: `Unit is ${unit.status.toLowerCase().replace(/_/g, " ")}` },
      { status: 409 },
    );
  }

  let agreementValue = input.agreementValue ?? null;
  if (input.costSheetId) {
    const sheet = await prisma.costSheet.findFirst({
      where: { id: input.costSheetId, unitId: unit.id },
    });
    if (!sheet) return badRequest("Cost sheet does not match this unit");
    if (sheet.status !== "APPROVED") {
      return NextResponse.json({ error: "Cost sheet discount is not approved yet" }, { status: 409 });
    }
    agreementValue ??= sheet.total;
  }
  agreementValue ??= unit.basePrice ?? null;

  const year = new Date().getFullYear();
  const count = await prisma.booking.count({ where: { projectId: unit.tower.projectId } });
  const tokenNumber =
    input.tokenNumber?.trim() ||
    `TKN-${unit.tower.project.slug.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase()}-${year}-${String(count + 1).padStart(3, "0")}`;

  const reserved = await prisma.unit.updateMany({
    where: { id: unit.id, status: { in: ["AVAILABLE", "ON_HOLD"] } },
    data: { status: "TOKEN_PENDING" },
  });
  if (reserved.count === 0) return NextResponse.json({ error: "Unit was just taken" }, { status: 409 });

  const booking = await prisma.booking.create({
    data: {
      tenantId: user.tenantId,
      projectId: unit.tower.projectId,
      unitId: unit.id,
      contactId: lead.contactId,
      projectLeadId: lead.id,
      salesExecutiveId: user.id,
      status: "TOKEN_PENDING",
      bookingAmount: input.bookingAmount,
      agreementValue,
      tokenNumber,
    },
  });

  await prisma.$transaction([
    prisma.unitHold.updateMany({
      where: { unitId: unit.id, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } },
      data: { status: "CONVERTED", releasedAt: new Date() },
    }),
    prisma.projectLead.update({
      where: { id: lead.id },
      data: { stage: advancedStage(lead.stage, "TOKEN"), lastContactAt: new Date() },
    }),
  ]);

  await audit(user, "booking", booking.id, "CREATE", {
    unitId: unit.id,
    projectLeadId: lead.id,
    bookingAmount: input.bookingAmount,
    tokenNumber,
  });

  await notifyRoles({
    tenantId: user.tenantId,
    roles: [...MANAGER_ROLES, "ACCOUNTS"],
    alsoUserIds: [lead.assignedToId],
    excludeUserIds: [user.id],
    type: "booking-updates",
    title: `Token received · ${unit.tower.name} · ${unit.unitNumber}`,
    body: `${lead.contact.fullName} · ${formatCurrency(input.bookingAmount)} · ${tokenNumber} · by ${user.fullName}. Awaiting confirmation.`,
    href: "/bookings",
  });

  return NextResponse.json({ ok: true, booking });
}
