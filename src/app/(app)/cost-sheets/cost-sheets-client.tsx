"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { DataTable } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { canExport } from "@/lib/rbac";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type CostSheetRow = {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  unitId: string | null;
  unitLabel: string | null;
  total: number;
  discount: number;
  status: string;
  updatedAt: string;
};

export function CostSheetsClient({
  sheets,
  projects,
  role,
}: {
  sheets: CostSheetRow[];
  projects: { id: string; name: string }[];
  role: Role;
}) {
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sheets.filter((s) => {
      if (projectId && s.projectId !== projectId) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.projectName.toLowerCase().includes(q) ||
        (s.unitLabel?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [sheets, search, projectId]);

  return (
    <>
      <PageHeader
        title="Cost sheets"
        description="Quotes by unit and project. Build new ones from a unit page; discounts go to Approvals."
      />
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        canExport={canExport(role)}
        onExport={() =>
          downloadCsv(
            "cost-sheets",
            toCsv(filtered, [
              { key: "name", header: "Name" },
              { key: "projectName", header: "Project" },
              { key: "unitLabel", header: "Unit" },
              { key: "total", header: "Total" },
              { key: "updatedAt", header: "Updated", format: (v) => formatDate(v as string) },
            ]),
            { entityType: "cost_sheet", label: "Cost sheets", rowCount: filtered.length },
          )
        }
        filters={[
          {
            key: "project",
            label: "Project",
            value: projectId,
            options: projects.map((p) => ({ label: p.name, value: p.id })),
            onChange: setProjectId,
          },
        ]}
      />
      <DataTable
        rows={filtered}
        columns={[
          { key: "name", header: "Name", render: (r) => r.name },
          { key: "project", header: "Project", render: (r) => r.projectName },
          {
            key: "unit",
            header: "Unit",
            render: (r) =>
              r.unitId && r.unitLabel ? (
                <Link
                  href={`/projects/${r.projectId}/units/${r.unitId}`}
                  className="text-accent-ink hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  {r.unitLabel}
                </Link>
              ) : (
                "—"
              ),
          },
          {
            key: "total",
            header: "Total",
            render: (r) => formatCurrency(r.total),
          },
          {
            key: "discount",
            header: "Discount",
            render: (r) => (r.discount ? formatCurrency(r.discount) : "—"),
          },
          {
            key: "status",
            header: "Status",
            render: (r) => <StatusBadge status={r.status} />,
          },
          {
            key: "updated",
            header: "Updated",
            className: "text-muted",
            render: (r) => formatDate(r.updatedAt),
          },
        ]}
      />
    </>
  );
}