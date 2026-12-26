import { PageHeader } from "@/components/patterns/page-header";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { getIntegrationCatalog } from "@/lib/integrations/catalog";
import { webhookPublicBase } from "@/lib/integrations/env";
import { IntegrationsBoard } from "./integrations-board";

export default async function AdminIntegrationsPage() {
  const user = await requireSession();
  const catalog = await getIntegrationCatalog(user.tenantId);
  const projects = user.tenantId
    ? await prisma.project.findMany({
        where: { tenantId: user.tenantId, status: "ACTIVE" },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : [];

  const base = webhookPublicBase() || process.env.AUTH_URL || "http://localhost:3000";

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Live channel status — set env keys to go from Ready / Needs keys to Connected."
      />
      <IntegrationsBoard
        catalog={catalog}
        projects={projects}
        webhooks={{
          meta: `${base.replace(/\/$/, "")}/api/webhooks/meta`,
          exotel: `${base.replace(/\/$/, "")}/api/webhooks/exotel`,
        }}
      />
    </>
  );
}
