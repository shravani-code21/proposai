import { format } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { MAX_HOLD_HOURS, OPEN_HOLD_STATUSES, releaseUnitIfFree } from "@/lib/inventory";
import { isManagerRole } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const schema = z.object({
  action: z.enum(["approve", "reject", "release", "extend"]),
  note: z.string().max(500).optional().nullable(),
  hours: z.number().int().min(1).max(MAX_HOLD_HOURS).optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const { action, note } = parsed.data;

  const { id } = await ctx.params;
  const hold = await prisma.unitHold.findFirst({
    where: { id, unit: { tower: { project: { tenantId: user.tenantId } } } },
    include: {
      unit: { include: { tower: { include: { project: { select: { name: true } } } } } },
      projectLead: { include: { contact: { select: { fullName: true } } } },
    },
  });
  if (!hold) return notFound("Hold not found");

  const manager = isManagerRole(user.role);
  const unitName = `${hold.unit.tower.name} · ${hold.unit.unitNumber}`;
  const href = `/projects/${hold.unit.tower.projectId}/units/${hold.unitId}`;
  const now = new Date();

  if (action === "approve" || action === "reject") {
    if (!manager) return forbidden("Only managers can decide holds");
    if (hold.status !== "PENDING_APPROVAL") return badRequest("Hold is not awaiting approval");
    if (action === "approve") {
      const requested = hold.expiresAt.getTime() - hold.createdAt.getTime();
      const expiresAt = new Date(now.getTime() + Math.max(requested, 60 * 60_000));
      await prisma.unitHold.update({
        where: { id },
        data: { status: "ACTIVE", decidedById: user.id, decidedAt: now, decisionNote: note || null, expiresAt },
      });
      await notifyUsers({
        tenantId: user.tenantId,
        userIds: [hold.userId],
        type: "approvals",
        title: `Hold approved · ${unitName}`,
        body: `Held until ${format(expiresAt, "d MMM, h:mm a")} · ${user.fullName}${note ? `: ${note}` : ""}`,
        href,
      });
    } else {
      await prisma.unitHold.update({
        where: { id },
        data: { status: "REJECTED", decidedById: user.id, decidedAt: now, decisionNote: note || null, releasedAt: now },
      });
      await releaseUnitIfFree(hold.unitId);
      await notifyUsers({
        tenantId: user.tenantId,
        userIds: [hold.userId],
        type: "approvals",
        title: `Hold rejected · ${unitName}`,
        body: `${user.fullName}${note ? `: ${note}` : ""}. The unit is back on sale.`,
        href,
      });
    }
  } else if (action === "release") {
    if (!manager && hold.userId !== user.id) return forbidden("Only the holder or a manager can release");
    if (!OPEN_HOLD_STATUSES.includes(hold.status)) return badRequest("Hold is no longer open");
    await prisma.unitHold.update({
      where: { id },
      data: { status: "RELEASED", releasedAt: now, decisionNote: note || hold.decisionNote },
    });
    await releaseUnitIfFree(hold.unitId);
    await notifyUsers({
      tenantId: user.tenantId,
      userIds: [hold.userId],
      excludeUserIds: [user.id],
      type: "approvals",
      title: `Hold released · ${unitName}`,
      body: `Released by ${user.fullName}${note ? `: ${note}` : ""}`,
      href,
    });
  } else {
    if (!manager) return forbidden("Only managers can extend holds");
    if (hold.status !== "ACTIVE") return badRequest("Only active holds can be extended");
    const hours = parsed.data.hours ?? 24;
    const expiresAt = new Date(Math.max(hold.expiresAt.getTime(), now.getTime()) + hours * 60 * 60_000);
    if (expiresAt.getTime() - now.getTime() > MAX_HOLD_HOURS * 60 * 60_000) {
      return badRequest("Holds cannot run longer than 7 days");
    }
    await prisma.unitHold.update({ where: { id }, data: { expiresAt } });
    await notifyUsers({
      tenantId: user.tenantId,
      userIds: [hold.userId],
      excludeUserIds: [user.id],
      type: "hold-expiry",
      title: `Hold extended · ${unitName}`,
      body: `Now until ${format(expiresAt, "d MMM, h:mm a")} · ${user.fullName}`,
      href,
    });
  }

  await audit(user, "unit_hold", id, action.toUpperCase(), { note, hours: parsed.data.hours });
  return NextResponse.json({ ok: true });
}
