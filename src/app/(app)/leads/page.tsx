import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { ActiveProjectBar } from "@/components/patterns/active-project-bar";
import { Badge } from "@/components/ui/badge";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import {
  findDuplicateActiveCallers,
  type DuplicateContactInfo,
} from "@/lib/duplicate-leads";
import { getActiveProjectId } from "@/lib/project-context";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { LeadsClient } from "./leads-client";

export default async function LeadsPage() {
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();

  const leadWhere = {
    tenantId: user.tenantId ?? undefined,
    ...(activeProjectId ? { projectId: activeProjectId } : {}),
    ...(user.role === "TELECALLER" ? { assignedToId: user.id } : {}),
  };

  const [leads, projects, activeProject] = await Promise.all([
    prisma.projectLead.findMany({
      where: leadWhere,
      orderBy: { updatedAt: "desc" },
      include: {
        contact: true,
        project: true,
        assignedTo: true,
      },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    activeProjectId
      ? prisma.project.findFirst({
          where: { id: activeProjectId, tenantId: user.tenantId ?? undefined },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);

  const unmasked = canViewUnmaskedPhone(user.role);
  const contactIds = [...new Set(leads.map((l) => l.contactId))];
  const duplicateMap =
    user.tenantId && contactIds.length > 0
      ? await findDuplicateActiveCallers(user.tenantId, contactIds)
      : new Map<string, DuplicateContactInfo>();

  const duplicateLeads = leads
    .map((l) => ({ lead: l, dup: duplicateMap.get(l.contactId) }))
    .filter(
      (entry): entry is { lead: (typeof leads)[number]; dup: DuplicateContactInfo } =>
        Boolean(entry.dup?.isDuplicate),
    );

  return (
    <>
      <ActiveProjectBar projectName={activeProject?.name ?? null} />
      {duplicateLeads.length > 0 ? (
        <div className="mb-4 rounded-2xl border border-warning/35 bg-warning-bg px-4 py-3 text-sm text-ink">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            <span className="font-semibold text-warning">
              {duplicateLeads.length} lead{duplicateLeads.length === 1 ? "" : "s"} active with
              multiple callers
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {duplicateLeads.slice(0, 8).map(({ lead, dup }) => (
              <Link
                key={lead.id}
                href={`/leads/${lead.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-warning/25 bg-surface px-2.5 py-1 text-xs transition-colors hover:border-warning/50"
              >
                <span className="font-medium text-ink">{lead.contact.fullName}</span>
                <Badge tone="warning">
                  {dup.distinctCallers} callers:{" "}
                  {[...new Set(dup.touches.map((t) => t.fullName))].join(", ")}
                </Badge>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      <LeadsClient
        role={user.role}
        projects={projects}
        leads={leads.map((l) => ({
          id: l.id,
          stage: l.stage,
          source: l.source,
          aiScore: l.aiScore,
          callStatus: l.callStatus,
          lastDisposition: l.lastDisposition,
          nextFollowUpAt: l.nextFollowUpAt?.toISOString() ?? null,
          updatedAt: l.updatedAt.toISOString(),
          contactName: l.contact.fullName,
          contactPhone: unmasked ? l.contact.phone : maskPhone(l.contact.phone),
          projectName: l.project.name,
          projectId: l.projectId,
          assigneeName: l.assignedTo?.fullName ?? null,
        }))}
      />
    </>
  );
}
