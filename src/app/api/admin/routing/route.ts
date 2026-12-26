import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canAccessAdmin } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  slaMinutes: z.number().int().min(1).max(10080),
  projectId: z.string().optional().nullable(),
  assignPool: z.enum(["TELECALLERS", "FIELD", "MANAGERS"]),
  description: z.string().max(500).optional().nullable(),
});

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!canAccessAdmin(authz.user.role) || !authz.user.tenantId) return forbidden();

  const rules = await prisma.routingRule.findMany({
    where: { tenantId: authz.user.tenantId, isActive: true },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ rules });
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!canAccessAdmin(authz.user.role) || !authz.user.tenantId) return forbidden();

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const rule = await prisma.routingRule.create({
    data: {
      tenantId: authz.user.tenantId,
      name: parsed.data.name.trim(),
      slaMinutes: parsed.data.slaMinutes,
      projectId: parsed.data.projectId || null,
      assignPool: parsed.data.assignPool,
      description: parsed.data.description?.trim() || null,
    },
  });

  await audit(authz.user, "routing_rule", rule.id, "CREATE", {
    name: rule.name,
    slaMinutes: rule.slaMinutes,
    assignPool: rule.assignPool,
  });

  return NextResponse.json({ ok: true, rule });
}
