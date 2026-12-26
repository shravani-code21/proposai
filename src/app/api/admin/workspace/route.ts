import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canAccessAdmin } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const schema = z.object({
  name: z.string().min(2).max(120),
  supportEmail: z.string().email().optional().nullable().or(z.literal("")),
  gstin: z.string().max(32).optional().nullable(),
});

export async function PATCH(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!canAccessAdmin(authz.user.role) || !authz.user.tenantId) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const tenant = await prisma.tenant.findUnique({ where: { id: authz.user.tenantId } });
  if (!tenant) return notFound("Workspace not found");

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      name: parsed.data.name.trim(),
      supportEmail: parsed.data.supportEmail?.trim() || null,
      gstin: parsed.data.gstin?.trim() || null,
    },
  });

  await audit(authz.user, "tenant", tenant.id, "UPDATE", {
    name: updated.name,
    supportEmail: updated.supportEmail,
    gstin: updated.gstin,
  });

  return NextResponse.json({ ok: true, tenant: updated });
}
