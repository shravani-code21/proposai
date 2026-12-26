import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { SiteVisitsClient } from "./site-visits-client";

export default async function SiteVisitsPage() {
  const { user } = await requireAppSession();

  const [visits, projects] = await Promise.all([
    prisma.siteVisit.findMany({
      where: { project: { tenantId: user.tenantId } },
      orderBy: { scheduledAt: "desc" },
      take: 500,
      include: {
        user: true,
        project: true,
        projectLead: { include: { contact: true } },
      },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <SiteVisitsClient
      role={user.role}
      projects={projects}
      visits={visits.map((v) => ({
        id: v.id,
        leadId: v.projectLeadId,
        contactName: v.projectLead.contact.fullName,
        projectName: v.project.name,
        userName: v.user.fullName,
        status: v.status,
        scheduledAt: v.scheduledAt.toISOString(),
      }))}
    />
  );
}