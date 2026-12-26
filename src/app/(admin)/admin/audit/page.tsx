import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { AuditTable } from "./audit-table";

export default async function AdminAuditPage() {
  const user = await requireSession();
  const logs = await prisma.auditLog.findMany({
    where: user.tenantId ? { tenantId: user.tenantId } : {},
    take: 200,
    orderBy: { createdAt: "desc" },
    include: { user: true },
  });

  const rows = logs.map((log) => ({
    id: log.id,
    createdAt: formatDate(log.createdAt, "dd MMM yyyy HH:mm"),
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    userName: log.user?.fullName ?? "System",
  }));

  return (
    <>
      <PageHeader title="Audit log" description="Immutable activity trail across workspace." />
      <PageSection title="Recent events">
        <AuditTable rows={rows} viewerRole={user.role} />
      </PageSection>
    </>
  );
}