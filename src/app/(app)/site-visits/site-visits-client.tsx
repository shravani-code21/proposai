"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { InteractiveDataTable as DataTable } from "@/components/patterns/data-table-client";
import { StatusBadge } from "@/components/patterns/status-badge";
import { canExport } from "@/lib/rbac";
import { formatDate } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type SiteVisitRow = {
  id: string;
  leadId: string;
  contactName: string;
  projectName: string;
  userName: string;
  status: string;
  scheduledAt: string;
};

export function SiteVisitsClient({
  visits,
  projects,
  role,
}: {
  visits: SiteVisitRow[];
  projects: { id: string; name: string }[];
  role: Role;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [projectId, setProjectId] = useState("");

  const statuses = useMemo(
    () => [...new Set(visits.map((v) => v.status))].sort(),
    [visits],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (status && v.status !== status) return false;
      if (projectId) {
        const p = projects.find((x) => x.id === projectId);
        if (p && v.projectName !== p.name) return false;
      }
      if (!q) return true;
      return (
        v.contactName.toLowerCase().includes(q) ||
        v.projectName.toLowerCase().includes(q)
      );
    });
  }, [visits, search, status, projectId, projects]);

  return (
    <>
      <PageHeader title="Site visits" description="Scheduled and completed site visits." />
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        canExport={canExport(role)}
        onExport={() =>
          downloadCsv(
            "site-visits",
            toCsv(filtered, [
              { key: "contactName", header: "Contact" },
              { key: "projectName", header: "Project" },
              { key: "userName", header: "Executive" },
              { key: "status", header: "Status" },
              {
                key: "scheduledAt",
                header: "Scheduled",
                format: (v) => formatDate(v as string),
              },
            ]),
            { entityType: "site_visit", label: "Site visits", rowCount: filtered.length },
          )
        }
        filters={[
          {
            key: "status",
            label: "Status",
            value: status,
            options: statuses.map((s) => ({ label: s, value: s })),
            onChange: setStatus,
          },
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
        onRowClick={(r) => router.push(`/leads/${r.leadId}`)}
        columns={[
          { key: "contact", header: "Contact", render: (r) => r.contactName },
          { key: "project", header: "Project", render: (r) => r.projectName },
          { key: "exec", header: "Executive", render: (r) => r.userName },
          {
            key: "status",
            header: "Status",
            render: (r) => <StatusBadge status={r.status} kind="generic" />,
          },
          {
            key: "when",
            header: "Scheduled",
            className: "text-muted",
            render: (r) => formatDate(r.scheduledAt, "dd MMM yyyy HH:mm"),
          },
          {
            key: "cal",
            header: "Calendar",
            render: (r) => (
              <span className="flex flex-wrap gap-2">
                <a
                  href={`/api/calendar/ics?visitId=${r.id}`}
                  className="text-[13px] font-medium text-accent hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  ICS
                </a>
                <button
                  type="button"
                  className="text-[13px] font-medium text-accent hover:underline"
                  onClick={(e) => {
                    e.stopPropagation();
                    void fetch(`/api/calendar/ics?visitId=${r.id}&format=google`)
                      .then((res) => res.json())
                      .then((data: { url?: string }) => {
                        if (data.url) window.open(data.url, "_blank");
                      });
                  }}
                >
                  Google
                </button>
              </span>
            ),
          },
        ]}
      />
    </>
  );
}