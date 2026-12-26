import { PageHeader } from "@/components/patterns/page-header";
import { ListPanel } from "@/components/patterns/section";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { ImportWizard } from "./import-wizard";

export default async function AdminImportsPage() {
  const user = await requireSession();
  const projects = await prisma.project.findMany({
    where: user.tenantId ? { tenantId: user.tenantId } : {},
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <>
      <PageHeader
        title="Bulk import"
        description="Upload Excel or CSV. Column titles are matched even when they differ from the sample."
      />
      <ListPanel className="p-5 sm:p-6">
        <ImportWizard projects={projects} />
      </ListPanel>
    </>
  );
}
