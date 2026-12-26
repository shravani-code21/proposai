import { PageHeader } from "@/components/patterns/page-header";
import { AssignBoard } from "@/components/calling/assign-board";
import { CallSheetUpload } from "@/components/calling/call-sheet-upload";
import { CreateCallSheetForm } from "@/app/(admin)/admin/call-sheets/create-call-sheet-form";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { redirect } from "next/navigation";

export default async function AssignWorkPage() {
  const { user } = await requireAppSession();
  if (!isManagerOpsRole(user.role)) redirect("/home");

  const tenantId = user.tenantId ?? undefined;
  const showPhone = canViewUnmaskedPhone(user.role);

  const [leads, projects, callers, sheetCallers] = await Promise.all([
    prisma.projectLead.findMany({
      where: tenantId ? { tenantId } : {},
      orderBy: { updatedAt: "desc" },
      take: 400,
      include: { contact: true, project: true, assignedTo: true },
    }),
    prisma.project.findMany({
      where: tenantId ? { tenantId } : {},
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        role: "TELECALLER",
        isActive: true,
      },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
    prisma.user.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        role: { in: ["TELECALLER", "SALES_MANAGER", "FIELD_SALES"] },
        isActive: true,
      },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Assign work"
        description="Give today’s list to telecallers, create a sheet from open leads, or upload Excel and split across callers."
      />
      <div className="mb-6 grid gap-4">
        <CallSheetUpload projects={projects} callers={sheetCallers} />
        <CreateCallSheetForm projects={projects} callers={sheetCallers} />
      </div>
      {callers.length === 0 ? (
        <p className="panel p-6 text-sm text-muted">
          No active telecallers yet. Ask a director to add a telecaller before assigning work.
        </p>
      ) : (
        <AssignBoard
          projects={projects}
          callers={callers}
          leads={leads.map((lead) => ({
            id: lead.id,
            name: lead.contact.fullName,
            phone: showPhone ? lead.contact.phone : maskPhone(lead.contact.phone),
            projectId: lead.projectId,
            projectName: lead.project.name,
            stage: lead.stage,
            callStatus: lead.callStatus,
            source: lead.source,
            assigneeName: lead.assignedTo?.fullName ?? null,
            assigneeId: lead.assignedToId,
          }))}
        />
      )}
    </>
  );
}
