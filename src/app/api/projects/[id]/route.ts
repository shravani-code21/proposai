import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canAccessAdmin } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const patchSchema = z.object({
  reraNumber: z.string().nullable().optional(),
  possessionDate: z.string().nullable().optional(),
  amenities: z.string().nullable().optional(),
  highlights: z.string().nullable().optional(),
  paymentPlan: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  status: z.string().min(1).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (
    !authz.user.tenantId ||
    (!canAccessAdmin(authz.user.role) && !isManagerOpsRole(authz.user.role))
  ) {
    return forbidden();
  }

  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const existing = await prisma.project.findFirst({
    where: { id, tenantId: authz.user.tenantId },
  });
  if (!existing) return notFound("Project not found");

  const updated = await prisma.project.update({
    where: { id: existing.id },
    data: parsed.data,
  });

  await audit(authz.user, "project", updated.id, "UPDATE_BRIEF", {
    fields: Object.keys(parsed.data),
  });

  return NextResponse.json({ project: updated });
}
