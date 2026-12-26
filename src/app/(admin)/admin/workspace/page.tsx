import { PageHeader } from "@/components/patterns/page-header";
import { ListPanel } from "@/components/patterns/section";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { WorkspaceForm } from "./workspace-form";

export default async function AdminWorkspacePage() {
  const user = await requireSession();
  const tenant = user.tenantId
    ? await prisma.tenant.findUnique({ where: { id: user.tenantId } })
    : await prisma.tenant.findFirst();

  return (
    <>
      <PageHeader
        title="Workspace settings"
        description="Tenant profile, branding, and regional defaults."
      />
      <ListPanel className="max-w-xl p-5 sm:p-6">
        <WorkspaceForm
          initial={{
            name: tenant?.name ?? "PropOS Demo",
            slug: tenant?.slug ?? "auric-homes",
            supportEmail: tenant?.supportEmail ?? "",
            gstin: tenant?.gstin ?? "",
          }}
        />
      </ListPanel>
    </>
  );
}
