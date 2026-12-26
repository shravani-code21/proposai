import { notFound } from "next/navigation";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { InventoryClient } from "./inventory-client";

export default async function ProjectInventoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireAppSession();

  const project = await prisma.project.findFirst({
    where: { id, tenantId: user.tenantId },
    select: { id: true, name: true },
  });
  if (!project) notFound();

  const units = await prisma.unit.findMany({
    where: { tower: { projectId: id } },
    orderBy: [{ tower: { sortOrder: "asc" } }, { floor: "desc" }, { unitNumber: "asc" }],
    include: { tower: { select: { id: true, name: true } } },
  });

  return (
    <InventoryClient
      projectId={project.id}
      projectName={project.name}
      role={user.role}
      units={units.map((u) => ({
        id: u.id,
        unitNumber: u.unitNumber,
        floor: u.floor,
        unitType: u.unitType,
        facing: u.facing,
        status: u.status,
        basePrice: u.basePrice,
        towerId: u.tower.id,
        towerName: u.tower.name,
      }))}
    />
  );
}