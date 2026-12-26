import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { canCreateProject } from "@/lib/rbac";
import { CreateProjectForm } from "./create-project-form";

type ProjectRow = {
  id: string;
  name: string;
  city: string | null;
  status: string;
  towers: number;
  units: number;
  updatedAt: Date;
};

export default async function AdminProjectsPage() {
  const user = await requireSession();
  const projects = await prisma.project.findMany({
    where: user.tenantId ? { tenantId: user.tenantId } : {},
    include: { towers: { include: { _count: { select: { units: true } } } } },
    orderBy: { name: "asc" },
  });

  const rows: ProjectRow[] = projects.map((p) => ({
    id: p.id,
    name: p.name,
    city: p.city,
    status: p.status,
    towers: p.towers.length,
    units: p.towers.reduce((n, t) => n + t._count.units, 0),
    updatedAt: p.updatedAt,
  }));

  const columns: Column<ProjectRow>[] = [
    { key: "name", header: "Project", render: (r) => r.name },
    { key: "city", header: "City", render: (r) => r.city ?? "—" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "towers", header: "Towers", render: (r) => String(r.towers) },
    { key: "units", header: "Units", render: (r) => String(r.units) },
    { key: "updated", header: "Updated", render: (r) => formatDate(r.updatedAt) },
    {
      key: "links",
      header: "Actions",
      render: (r) => (
        <span className="flex gap-2 text-xs">
          <Link className="text-accent-ink hover:underline" href={`/admin/projects/${r.id}/pricing`}>
            Pricing
          </Link>
          <Link className="text-accent-ink hover:underline" href={`/admin/projects/${r.id}/assets`}>
            Assets
          </Link>
          <Link className="text-accent-ink hover:underline" href={`/projects/${r.id}/inventory`}>
            Inventory
          </Link>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Projects"
        description="Create developments, seed inventory, then attach pricing, leads, and call sheets."
        actions={
          canCreateProject(user.role) ? (
            <Link href="/projects/new">
              <Button variant="accent" size="sm">
                Add project
              </Button>
            </Link>
          ) : null
        }
      />

      <p className="mb-6 text-[13px] leading-relaxed text-muted">
        Create the development, then attach pricing, import leads, and build call sheets for
        telecallers.
      </p>

      {canCreateProject(user.role) ? (
        <div className="mb-8">
          <CreateProjectForm />
        </div>
      ) : null}
      <DataTable columns={columns} rows={rows} />
    </>
  );
}
