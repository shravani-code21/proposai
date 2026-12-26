import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { CostSheetsClient } from "./cost-sheets-client";

export default async function CostSheetsPage() {
  const { user } = await requireAppSession();

  const [sheets, projects] = await Promise.all([
    prisma.costSheet.findMany({
      where: { project: { tenantId: user.tenantId } },
      orderBy: { updatedAt: "desc" },
      include: {
        project: { select: { id: true, name: true } },
        unit: { select: { id: true, unitNumber: true, tower: { select: { name: true } } } },
      },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <CostSheetsClient
      role={user.role}
      projects={projects}
      sheets={sheets.map((s) => ({
        id: s.id,
        name: s.name,
        projectId: s.projectId,
        projectName: s.project.name,
        unitId: s.unitId,
        unitLabel: s.unit
          ? `${s.unit.tower.name} ${s.unit.unitNumber}`
          : null,
        total: s.total,
        discount: s.discount,
        status: s.status,
        updatedAt: s.updatedAt.toISOString(),
      }))}
    />
  );
}