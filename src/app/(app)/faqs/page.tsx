import { PageHeader } from "@/components/patterns/page-header";
import { ActiveProjectBar } from "@/components/patterns/active-project-bar";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { getActiveProjectId } from "@/lib/project-context";
import { canAccessAdmin } from "@/lib/rbac";
import { FaqsClient } from "./faqs-client";

export default async function FaqsPage() {
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();
  const canManage = canAccessAdmin(user.role) || isManagerOpsRole(user.role);

  const [projects, faqs, activeProject] = await Promise.all([
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.projectFaq.findMany({
      where: { tenantId: user.tenantId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      include: { project: { select: { id: true, name: true } } },
    }),
    activeProjectId
      ? prisma.project.findFirst({
          where: { id: activeProjectId, tenantId: user.tenantId },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader
        title="Project FAQs"
        description="Quick answers for telecallers handling buyer questions and objections. Managers and directors can add FAQs per project."
      />
      <ActiveProjectBar projectName={activeProject?.name ?? null} />
      <FaqsClient
        projects={projects}
        initialProjectId={activeProjectId ?? ""}
        canManage={canManage}
        initialFaqs={faqs.map((f) => ({
          id: f.id,
          projectId: f.projectId,
          projectName: f.project.name,
          question: f.question,
          answer: f.answer,
          category: f.category,
        }))}
      />
    </>
  );
}
