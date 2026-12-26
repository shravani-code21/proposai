import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { CpLeadsTable } from "./leads-table";

export default async function CpLeadsPage() {
  const user = await requireSession();
  const cp = await prisma.channelPartner.findFirst({ where: { userId: user.id } });

  const locks = cp
    ? await prisma.cpLeadLock.findMany({
        where: { channelPartnerId: cp.id },
        include: {
          projectLead: {
            include: { contact: true, project: true },
          },
        },
        orderBy: { lockedAt: "desc" },
      })
    : [];

  const rows = locks.map((lock) => ({
    id: lock.id,
    contact: lock.projectLead.contact.fullName,
    project: lock.projectLead.project.name,
    stage: lock.projectLead.stage,
    lockedAt: formatDate(lock.lockedAt),
    expiresAt: lock.expiresAt ? formatDate(lock.expiresAt) : null,
  }));

  return (
    <>
      <PageHeader title="My leads" description="CP-exclusive locks tied to your firm." />
      <PageSection title="Locked leads">
        <CpLeadsTable rows={rows} />
      </PageSection>
    </>
  );
}