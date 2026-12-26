import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canUpdateLead } from "@/lib/rbac";

const updateSchema = z.object({
  stage: z.string().min(1).optional(),
  notes: z.string().optional().nullable(),
  preferredUnit: z.string().optional().nullable(),
  budgetMin: z.number().int().nonnegative().optional().nullable(),
  budgetMax: z.number().int().nonnegative().optional().nullable(),
  source: z.string().optional().nullable(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  callStatus: z.enum(["OPEN", "IN_PROGRESS", "DONE", "PARKED"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId || !canUpdateLead(user.role)) return forbidden();

  const { id } = await context.params;
  const json = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(json);
  if (!parsed.success) return badRequest();

  const existing = await prisma.projectLead.findFirst({
    where: {
      id,
      tenantId: user.tenantId,
    },
  });
  if (!existing) return notFound("Lead not found");

  // Telecallers may only edit leads assigned to them (unless unassigned).
  if (
    user.role === "TELECALLER" &&
    existing.assignedToId &&
    existing.assignedToId !== user.id
  ) {
    return forbidden("You can only update leads assigned to you");
  }

  const data = parsed.data;
  const updated = await prisma.projectLead.update({
    where: { id },
    data: {
      ...(data.stage !== undefined ? { stage: data.stage } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.preferredUnit !== undefined
        ? { preferredUnit: data.preferredUnit }
        : {}),
      ...(data.budgetMin !== undefined ? { budgetMin: data.budgetMin } : {}),
      ...(data.budgetMax !== undefined ? { budgetMax: data.budgetMax } : {}),
      ...(data.source !== undefined ? { source: data.source } : {}),
      ...(data.nextFollowUpAt !== undefined
        ? { nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null }
        : {}),
      ...(data.callStatus !== undefined ? { callStatus: data.callStatus } : {}),
      lastContactAt: new Date(),
    },
  });

  if (user.tenantId) {
    await prisma.auditLog.create({
      data: {
        tenantId: user.tenantId,
        userId: user.id,
        entityType: "project_lead",
        entityId: id,
        action: "UPDATE",
        metadata: JSON.stringify(data),
      },
    });
  }

  return NextResponse.json({ ok: true, lead: updated });
}
