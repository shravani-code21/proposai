import { PageHeader } from "@/components/patterns/page-header";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { canAccessAdmin } from "@/lib/rbac";
import { redirect } from "next/navigation";
import { RoutingBoard } from "./routing-board";

export default async function AdminRoutingPage() {
  const user = await requireSession();
  if (!canAccessAdmin(user.role) || !user.tenantId) redirect("/admin");

  const [rules, projects] = await Promise.all([
    prisma.routingRule.findMany({
      where: { tenantId: user.tenantId, isActive: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Routing & SLA"
        description="Lead assignment rules and service-level targets for this workspace."
      />
      <RoutingBoard
        rules={rules.map((r) => ({
          id: r.id,
          name: r.name,
          slaMinutes: r.slaMinutes,
          projectId: r.projectId,
          assignPool: r.assignPool,
          description: r.description,
        }))}
        projects={projects}
      />
    </>
  );
}
