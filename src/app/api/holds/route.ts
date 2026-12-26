import { format } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { notifyRoles, notifyUsers } from "@/lib/integrations/notify";
import { DEFAULT_HOLD_HOURS, MAX_HOLD_HOURS } from "@/lib/inventory";
import { canSellUnits, isManagerRole, MANAGER_ROLES } from "@/lib/rbac";
import { advancedStage, audit, findLeadForUser } from "@/lib/workflow";

const schema = z.object({
  unitId: z.string().min(1),
  projectLeadId: z.string().min(1).optional().nullable(),
  hours: z.number().int().min(1).max(MAX_HOLD_HOURS).optional(),
  reason: z.string().max(500).optional().nullable(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId || !canSellUnits(user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const unit = await prisma.unit.findFirst({
    where: { id: parsed.data.unitId, tower: { project: { tenantId: user.tenantId } } },
    include: { tower: { include: { project: { select: { id: true, name: true } } } } },
  });
  if (!unit) return notFound("Unit not found");

  let lead: Awaited<ReturnType<typeof findLeadForUser>> = null;
  if (parsed.data.projectLeadId) {
    lead = await findLeadForUser(user, parsed.data.projectLeadId);
    if (!lead) return notFound("Lead not found");
    if (lead.projectId !== unit.tower.projectId) {
      return badRequest("Lead belongs to a different project");
    }
  }

  const reserved = await prisma.unit.updateMany({
    where: { id: unit.id, status: "AVAILABLE" },
    data: { status: "ON_HOLD" },
  });
  if (reserved.count === 0) {
    return NextResponse.json(
      { error: `Unit is ${unit.status.toLowerCase().replace(/_/g, " ")}, not available` },
      { status: 409 },
    );
  }

  const direct = isManagerRole(user.role);
  const hours = parsed.data.hours ?? DEFAULT_HOLD_HOURS;
  const expiresAt = new Date(Date.now() + hours * 60 * 60_000);
  const hold = await prisma.unitHold.create({
    data: {
      unitId: unit.id,
      userId: user.id,
      projectLeadId: lead?.id ?? null,
      reason: parsed.data.reason?.trim() || null,
      status: direct ? "ACTIVE" : "PENDING_APPROVAL",
      expiresAt,
      ...(direct ? { decidedById: user.id, decidedAt: new Date() } : {}),
    },
  });

  if (lead) {
    await prisma.projectLead.update({
      where: { id: lead.id },
      data: { stage: advancedStage(lead.stage, "NEGOTIATION") },
    });
  }

  await audit(user, "unit_hold", hold.id, direct ? "CREATE" : "REQUEST", {
    unitId: unit.id,
    projectLeadId: lead?.id ?? null,
    hours,
  });

  const unitName = `${unit.tower.name} · ${unit.unitNumber}`;
  const forWhom = lead ? ` for ${lead.contact.fullName}` : "";
  if (direct) {
    await notifyUsers({
      tenantId: user.tenantId,
      userIds: [lead?.assignedToId],
      excludeUserIds: [user.id],
      type: "approvals",
      title: `${unitName} held${forWhom}`,
      body: `${unit.tower.project.name} · until ${format(expiresAt, "d MMM, h:mm a")} · by ${user.fullName}`,
      href: `/projects/${unit.tower.projectId}/units/${unit.id}`,
    });
  } else {
    await notifyRoles({
      tenantId: user.tenantId,
      roles: MANAGER_ROLES,
      excludeUserIds: [user.id],
      type: "approvals",
      title: `Hold request · ${unitName}`,
      body: `${user.fullName} wants to hold ${unitName}${forWhom} for ${hours}h · ${unit.tower.project.name}`,
      href: "/approvals",
    });
  }

  return NextResponse.json({ ok: true, hold });
}
