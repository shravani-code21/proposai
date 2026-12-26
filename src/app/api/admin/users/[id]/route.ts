import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import {
  createPasswordLink,
  exposeLinksInResponse,
  INVITE_TTL_MS,
  sendInviteEmail,
} from "@/lib/password-tokens";
import { canManageUsers, ROLES, roleLabel } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const schema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(20).optional().nullable(),
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
  action: z.literal("send_link").optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const actor = authz.user;
  if (!actor.tenantId || !canManageUsers(actor.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const input = parsed.data;

  const { id } = await ctx.params;
  const target = await prisma.user.findFirst({ where: { id, tenantId: actor.tenantId } });
  if (!target) return notFound("User not found");

  const touchesSuperAdmin = target.role === "SUPER_ADMIN" || input.role === "SUPER_ADMIN";
  if (touchesSuperAdmin && actor.role !== "SUPER_ADMIN") {
    return forbidden("Only a super admin can manage super admin accounts");
  }
  if (target.id === actor.id && (input.isActive === false || (input.role && input.role !== target.role))) {
    return badRequest("You cannot deactivate yourself or change your own role");
  }

  if (input.action === "send_link") {
    if (!target.isActive) return badRequest("Activate the user first");
    const url = await createPasswordLink(target.id, INVITE_TTL_MS, new URL(request.url).origin);
    const tenant = await prisma.tenant.findUnique({ where: { id: actor.tenantId }, select: { name: true } });
    const mail = await sendInviteEmail({
      to: target.email,
      name: target.fullName.split(" ")[0] || "there",
      inviterName: actor.fullName,
      workspace: tenant?.name ?? "PropOS",
      role: roleLabel(target.role),
      url,
    });
    await audit(actor, "user", target.id, "SEND_PASSWORD_LINK");
    return NextResponse.json({
      ok: true,
      emailed: mail.ok && mail.provider === "resend",
      ...(exposeLinksInResponse() ? { inviteUrl: url } : {}),
    });
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(input.fullName ? { fullName: input.fullName.trim() } : {}),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
      ...(input.role ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: { id: true, fullName: true, email: true, role: true, phone: true, isActive: true },
  });

  if (input.isActive === false) {
    await prisma.projectLead.updateMany({
      where: { tenantId: actor.tenantId, assignedToId: id, callStatus: { in: ["OPEN", "IN_PROGRESS"] } },
      data: { assignedToId: null },
    });
  }

  await audit(actor, "user", id, "UPDATE", {
    ...input,
    previousRole: input.role && input.role !== target.role ? target.role : undefined,
  });

  if (input.role && input.role !== target.role && updated.isActive) {
    await notifyUsers({
      tenantId: actor.tenantId,
      userIds: [id],
      type: "account-security",
      title: "Your role changed",
      body: `${actor.fullName} changed your role from ${roleLabel(target.role)} to ${roleLabel(input.role)}.`,
      href: "/settings/profile",
    });
  }
  if (input.isActive === true && !target.isActive) {
    await notifyUsers({
      tenantId: actor.tenantId,
      userIds: [id],
      type: "account-security",
      title: "Your account was reactivated",
      body: `${actor.fullName} restored your PropOS access.`,
      href: "/",
    });
  }

  return NextResponse.json({ ok: true, user: updated });
}
