import { notFound } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/format";

type UnitRow = {
  id: string;
  tower: string;
  unitNumber: string;
  unitType: string | null;
  floor: number | null;
  basePrice: number | null;
  status: string;
};

export default async function ProjectPricingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireSession();

  const project = await prisma.project.findFirst({
    where: {
      id,
      ...(user.tenantId ? { tenantId: user.tenantId } : {}),
    },
    include: {
      towers: {
        orderBy: { sortOrder: "asc" },
        include: { units: { orderBy: { unitNumber: "asc" } } },
      },
    },
  });

  if (!project) notFound();

  const rows: UnitRow[] = project.towers.flatMap((tower) =>
    tower.units.map((u) => ({
      id: u.id,
      tower: tower.name,
      unitNumber: u.unitNumber,
      unitType: u.unitType,
      floor: u.floor,
      basePrice: u.basePrice,
      status: u.status,
    })),
  );

  const columns: Column<UnitRow>[] = [
    { key: "tower", header: "Tower", render: (r) => r.tower },
    { key: "unit", header: "Unit", render: (r) => r.unitNumber },
    { key: "type", header: "Type", render: (r) => r.unitType ?? "—" },
    { key: "floor", header: "Floor", render: (r) => (r.floor != null ? String(r.floor) : "—") },
    {
      key: "base",
      header: "Base price",
      render: (r) => formatCurrency(r.basePrice),
    },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} kind="unit" /> },
  ];

  return (
    <>
      <PageHeader
        title={`Pricing · ${project.name}`}
        description="Unit base price matrix pulled from inventory master."
      />
      <DataTable columns={columns} rows={rows} emptyTitle="No units configured" />
    </>
  );
}