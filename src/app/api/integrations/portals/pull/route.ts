import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { canAccessAdmin } from "@/lib/rbac";
import { pullPortalFeed } from "@/lib/integrations/portals";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { prisma } from "@/lib/db";
import { notifyRoles } from "@/lib/integrations/notify";

const schema = z.object({
  portal: z.enum(["99acres", "magicbricks"]),
  projectId: z.string().min(1),
  feedBody: z.string().optional(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canAccessAdmin(authz.user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("portal and projectId required");

  const project = await prisma.project.findFirst({
    where: { id: parsed.data.projectId, tenantId: authz.user.tenantId },
  });
  if (!project) return badRequest("Invalid project");

  const result = await pullPortalFeed({
    portal: parsed.data.portal,
    tenantId: authz.user.tenantId,
    projectId: parsed.data.projectId,
    feedBody: parsed.data.feedBody,
  });

  const provider =
    parsed.data.portal === "99acres" ? "PORTAL_99ACRES" : "PORTAL_MAGICBRICKS";

  if (!result.ok) {
    await upsertIntegrationStatus({
      tenantId: authz.user.tenantId,
      provider,
      status: "ERROR",
      lastError: result.error,
    });
    await notifyRoles({
      tenantId: authz.user.tenantId,
      roles: ["SUPER_ADMIN", "DIRECTOR"],
      type: "integration-alerts",
      title: `${parsed.data.portal === "99acres" ? "99acres" : "MagicBricks"} sync failed`,
      body: `${project.name}: ${result.error}`,
      href: "/admin/integrations",
    });
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  await upsertIntegrationStatus({
    tenantId: authz.user.tenantId,
    provider,
    status: "CONNECTED",
    touched: true,
  });

  await prisma.auditLog.create({
    data: {
      tenantId: authz.user.tenantId,
      userId: authz.user.id,
      entityType: "import",
      entityId: parsed.data.projectId,
      action: "PORTAL_FEED_PULL",
      metadata: JSON.stringify({
        portal: parsed.data.portal,
        created: result.created,
        skipped: result.skipped,
      }),
    },
  });

  return NextResponse.json(result);
}
