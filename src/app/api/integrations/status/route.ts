import { NextResponse } from "next/server";
import { forbidden, requireApiUser } from "@/lib/api-auth";
import { canAccessAdmin } from "@/lib/rbac";
import { getIntegrationCatalog } from "@/lib/integrations/catalog";
import { webhookPublicBase } from "@/lib/integrations/env";

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!canAccessAdmin(authz.user.role)) return forbidden();

  const catalog = await getIntegrationCatalog(authz.user.tenantId);
  const base = webhookPublicBase() || new URL(request.url).origin;

  return NextResponse.json({
    catalog,
    webhooks: {
      meta: `${base}/api/webhooks/meta`,
      exotel: `${base}/api/webhooks/exotel`,
    },
  });
}
