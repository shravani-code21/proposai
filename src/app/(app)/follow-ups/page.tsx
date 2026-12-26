import { ActiveProjectBar } from "@/components/patterns/active-project-bar";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/duplicate-leads";
import { WASTE_DISPOSITIONS } from "@/lib/lead-buckets";
import { getActiveProjectId } from "@/lib/project-context";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { FollowUpsClient } from "./follow-ups-client";

export default async function FollowUpsPage() {
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();
  const unmasked = canViewUnmaskedPhone(user.role);

  const [leads, activeProject] = await Promise.all([
    prisma.projectLead.findMany({
      where: {
        tenantId: user.tenantId ?? undefined,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
        ...(user.role === "TELECALLER" ? { assignedToId: user.id } : {}),
        stage: { not: "LOST" },
        callStatus: { not: "PARKED" },
        OR: [
          { nextFollowUpAt: { not: null } },
          {
            lastDisposition: {
              in: ["NO_ANSWER", "BUSY", "CALLBACK", "SWITCHED_OFF", "BROCHURE_SENT"],
            },
          },
        ],
      },
      orderBy: [{ nextFollowUpAt: "asc" }, { updatedAt: "desc" }],
      take: 250,
      include: { contact: true, project: true, assignedTo: { select: { fullName: true } } },
    }),
    activeProjectId
      ? prisma.project.findFirst({
          where: { id: activeProjectId, tenantId: user.tenantId ?? undefined },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);

  const clean = leads.filter(
    (l) => !WASTE_DISPOSITIONS.has((l.lastDisposition ?? "").toUpperCase()),
  );

  return (
    <>
      <ActiveProjectBar projectName={activeProject?.name ?? null} />
      <FollowUpsClient
        role={user.role}
        todayStartIso={startOfDay().toISOString()}
        todayEndIso={endOfDay().toISOString()}
        rows={clean.map((l) => ({
          id: l.id,
          name: l.contact.fullName,
          phone: unmasked ? l.contact.phone : maskPhone(l.contact.phone),
          project: l.project.name,
          disposition: l.lastDisposition,
          callStatus: l.callStatus,
          stage: l.stage,
          nextFollowUpAt: l.nextFollowUpAt?.toISOString() ?? null,
          attempts: l.attemptCount,
          assigneeName: l.assignedTo?.fullName ?? null,
        }))}
      />
    </>
  );
}
