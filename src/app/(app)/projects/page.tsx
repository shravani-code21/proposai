import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { ActiveProjectBar } from "@/components/patterns/active-project-bar";
import { ProjectPicker } from "@/components/patterns/project-picker";
import { Button } from "@/components/ui/button";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { getActiveProjectId } from "@/lib/project-context";
import { canCreateProject, roleLabel } from "@/lib/rbac";

export default async function ProjectsPage() {
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();
  const canCreate = canCreateProject(user.role);

  const projects = await prisma.project.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: {
          projectLeads: true,
          bookings: true,
          towers: true,
          siteVisits: true,
          callSheets: true,
          assets: true,
          faqs: true,
        },
      },
      towers: {
        include: {
          units: {
            select: { status: true, basePrice: true },
          },
        },
      },
    },
  });

  const active = projects.find((p) => p.id === activeProjectId);

  return (
    <>
      <PageHeader
        title="Projects"
        description={`Select the development you are working on today. Your ${roleLabel(user.role).toLowerCase()} view will stay scoped to that project.`}
        actions={
          canCreate ? (
            <Link href="/projects/new">
              <Button variant="accent" size="sm">
                Add project
              </Button>
            </Link>
          ) : null
        }
      />
      <ActiveProjectBar projectName={active?.name ?? null} />
      <ProjectPicker
        activeProjectId={activeProjectId}
        canCreate={canCreate}
        projects={projects.map((project) => {
          const allUnits = project.towers.flatMap((t) => t.units);
          const prices = allUnits
            .map((u) => u.basePrice)
            .filter((p): p is number => p != null && p > 0);
          return {
            id: project.id,
            name: project.name,
            city: project.city,
            state: project.state,
            status: project.status,
            projectType: project.projectType,
            towers: project._count.towers,
            units: allUnits.length,
            availableUnits: allUnits.filter((u) => u.status === "AVAILABLE").length,
            bookedUnits: allUnits.filter((u) => u.status === "BOOKED").length,
            heldUnits: allUnits.filter((u) => u.status === "HOLD").length,
            minPrice: prices.length ? Math.min(...prices) : null,
            maxPrice: prices.length ? Math.max(...prices) : null,
            leads: project._count.projectLeads,
            bookings: project._count.bookings,
            siteVisits: project._count.siteVisits,
            callSheets: project._count.callSheets,
            assets: project._count.assets,
            faqs: project._count.faqs,
            reraNumber: project.reraNumber,
            possessionDate: project.possessionDate,
          };
        })}
      />
    </>
  );
}
