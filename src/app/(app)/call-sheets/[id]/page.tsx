import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import {
  findDuplicateActiveCallers,
  startOfDay,
  type DuplicateContactInfo,
} from "@/lib/duplicate-leads";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { getProjectBriefData } from "@/lib/project-brief";
import { canAccessAdmin, canExport, canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { parseUserPrefs } from "@/lib/user-prefs";
import { CallSheetWorkbench } from "./call-sheet-workbench";
import { ManagerCallSheetView } from "./manager-call-sheet-view";
import { SheetActions } from "./sheet-actions";

const STATUS_PRIORITY: Record<string, number> = {
  OPEN: 0,
  PENDING: 1,
  SKIPPED: 2,
  DONE: 3,
};

export default async function CallSheetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireAppSession();
  const canManage = canAccessAdmin(user.role) || isManagerOpsRole(user.role);

  const [sheet, transferCallers, projects, dbUser] = await Promise.all([
    prisma.callSheet.findFirst({
      where: {
        id,
        tenantId: user.tenantId ?? undefined,
        ...(user.role === "TELECALLER"
          ? { OR: [{ assignedToId: user.id }, { assignedToId: null }] }
          : {}),
      },
      include: {
        project: { select: { id: true, name: true } },
        assignedTo: true,
        items: {
          orderBy: { sortOrder: "asc" },
          include: {
            projectLead: { include: { contact: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        ...(user.tenantId ? { tenantId: user.tenantId } : {}),
        role: {
          in: [
            "TELECALLER",
            "SALES_MANAGER",
            "FIELD_SALES",
            "PROJECT_HEAD",
            "DIRECTOR",
            "SUPER_ADMIN",
          ],
        },
        isActive: true,
      },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, role: true },
    }),
    prisma.project.findMany({
      where: { ...(user.tenantId ? { tenantId: user.tenantId } : {}) },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { preferences: true },
    }),
  ]);

  if (!sheet) notFound();

  const sheetAssignCallers = canManage
    ? transferCallers.filter((c) =>
        ["TELECALLER", "SALES_MANAGER", "FIELD_SALES"].includes(c.role),
      )
    : [];

  const contactIds = [...new Set(sheet.items.map((i) => i.projectLead.contactId))];
  const [prefs, projectBrief, duplicateMap] = await Promise.all([
    Promise.resolve(parseUserPrefs(dbUser?.preferences)),
    getProjectBriefData(sheet.tenantId, sheet.projectId),
    contactIds.length > 0
      ? findDuplicateActiveCallers(sheet.tenantId, contactIds)
      : Promise.resolve(new Map<string, DuplicateContactInfo>()),
  ]);
  if (!projectBrief) notFound();

  const isCarryover = sheet.allottedDate < startOfDay();
  const duplicateCallers = Object.fromEntries(duplicateMap);
  const isCaller = user.role === "TELECALLER";

  const canExportSheet = canExport(user.role);

  const sortedItems = [...sheet.items].sort((a, b) => {
    const pa = STATUS_PRIORITY[a.status] ?? 99;
    const pb = STATUS_PRIORITY[b.status] ?? 99;
    if (pa !== pb) return pa - pb;

    if (a.status === "OPEN" && b.status === "OPEN") {
      const fa = a.projectLead.nextFollowUpAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const fb = b.projectLead.nextFollowUpAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (fa !== fb) return fa - fb;
    }

    return a.sortOrder - b.sortOrder;
  });

  const canSeePhone = canViewUnmaskedPhone(user.role) || user.role === "TELECALLER";
  const mappedItems = sortedItems.map((item) => ({
    id: item.id,
    status: item.status,
    disposition: item.disposition,
    notes: item.notes,
    leadId: item.projectLeadId,
    contactId: item.projectLead.contactId,
    contactName: item.projectLead.contact.fullName,
    phone: canSeePhone
      ? item.projectLead.contact.phone
      : maskPhone(item.projectLead.contact.phone),
    stage: item.projectLead.stage,
    callStatus: item.projectLead.callStatus,
    attemptCount: item.projectLead.attemptCount,
    intentTag: item.projectLead.intentTag,
    source: item.projectLead.source,
    leadNotes: item.projectLead.notes,
    preferredUnit: item.projectLead.preferredUnit,
    budgetMax: item.projectLead.budgetMax,
    nextFollowUpAt: item.projectLead.nextFollowUpAt?.toISOString() ?? null,
  }));

  return (
    <>
      <PageHeader
        title={sheet.name}
        description={`${sheet.project.name}${sheet.assignedTo ? ` · ${sheet.assignedTo.fullName}` : " · Pool (unassigned)"} · ${sheet.status}`}
        actions={
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <Link href="/call-sheets" className="text-sm font-medium text-accent-ink hover:underline">
              ← All sheets
            </Link>
            <SheetActions
              sheetId={sheet.id}
              sheetName={sheet.name}
              status={sheet.status}
              assignedToId={sheet.assignedToId}
              callers={sheetAssignCallers}
              canManage={canManage}
              canExportSheet={canExportSheet}
            />
          </div>
        }
      />
      {canManage ? (
        <ManagerCallSheetView
          sheetId={sheet.id}
          sheetAssignedToId={sheet.assignedToId}
          allottedDate={sheet.allottedDate.toISOString()}
          isCarryover={isCarryover}
          projectBrief={projectBrief}
          projects={projects}
          callers={transferCallers}
          duplicateCallers={duplicateCallers}
          renderedAtMs={startOfDay().getTime() + (new Date().getTime() - startOfDay().getTime())}
          items={mappedItems}
        />
      ) : (
        <CallSheetWorkbench
          sheetId={sheet.id}
          sheetAssignedToId={sheet.assignedToId}
          currentUserId={user.id}
          isCaller={isCaller}
          allottedDate={sheet.allottedDate.toISOString()}
          isCarryover={isCarryover}
          projectBrief={projectBrief}
          projects={projects}
          callers={transferCallers}
          duplicateCallers={duplicateCallers}
          defaultFollowUp={prefs.defaultFollowUp}
          canSeePhone={canSeePhone}
          items={mappedItems}
        />
      )}
    </>
  );
}
