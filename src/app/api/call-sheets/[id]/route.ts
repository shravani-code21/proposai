import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canAccessAdmin } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const patchSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  assignedToId: z.string().nullable().optional(),
  status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]).optional(),
});

function isManager(role: string) {
  return canAccessAdmin(role) || isManagerOpsRole(role);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();

  const { id } = await context.params;
  const sheet = await prisma.callSheet.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      project: true,
      assignedTo: { select: { id: true, fullName: true, email: true } },
      _count: { select: { items: true } },
    },
  });

  if (!sheet) return notFound("Call sheet not found");

  if (
    user.role === "TELECALLER" &&
    sheet.assignedToId &&
    sheet.assignedToId !== user.id
  ) {
    return forbidden("Not your call sheet");
  }

  return NextResponse.json({ sheet });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();
  if (!isManager(user.role)) return forbidden();

  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const existing = await prisma.callSheet.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      project: { select: { name: true } },
      _count: { select: { items: true } },
    },
  });
  if (!existing) return notFound("Call sheet not found");

  const { name, description, assignedToId, status } = parsed.data;

  if (assignedToId) {
    const assignee = await prisma.user.findFirst({
      where: { id: assignedToId, tenantId: user.tenantId, isActive: true },
      select: { id: true },
    });
    if (!assignee) return badRequest("Assignee not found");
  }

  const sheet = await prisma.callSheet.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(assignedToId !== undefined ? { assignedToId } : {}),
      ...(status !== undefined ? { status } : {}),
    },
    include: {
      project: true,
      assignedTo: { select: { id: true, fullName: true, email: true } },
      _count: { select: { items: true } },
    },
  });

  if (assignedToId !== undefined && assignedToId !== existing.assignedToId) {
    if (assignedToId) {
      await notifyUsers({
        tenantId: user.tenantId,
        userIds: [assignedToId],
        excludeUserIds: [user.id],
        type: "callsheet-assign",
        title: "Call sheet assigned",
        body: `${sheet.name} · ${existing._count.items} lead${existing._count.items === 1 ? "" : "s"} · ${existing.project.name}`,
        href: `/call-sheets/${id}`,
      });
    }
    await audit(user, "call_sheet", id, "REASSIGN", {
      from: existing.assignedToId,
      to: assignedToId,
    });
  }

  if (name !== undefined || description !== undefined || status !== undefined) {
    await audit(user, "call_sheet", id, "UPDATE", {
      ...(name !== undefined ? { name } : {}),
      ...(status !== undefined ? { status } : {}),
    });
  }

  return NextResponse.json({ ok: true, sheet });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();
  if (!isManager(user.role)) return forbidden();

  const { id } = await context.params;
  const existing = await prisma.callSheet.findFirst({
    where: { id, tenantId: user.tenantId },
    select: { id: true, name: true },
  });
  if (!existing) return notFound("Call sheet not found");

  await prisma.callSheet.delete({ where: { id } });
  await audit(user, "call_sheet", id, "DELETE", { name: existing.name });

  return NextResponse.json({ ok: true });
}
