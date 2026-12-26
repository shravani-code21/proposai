"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { MobileSectionTabs } from "@/components/patterns/mobile-section-tabs";
import { InteractiveDataTable as DataTable } from "@/components/patterns/data-table-client";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Badge } from "@/components/ui/badge";
import { canExport, canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { classifyLeadBucket, type LeadBucket } from "@/lib/lead-buckets";
import { formatDate } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type LeadRow = {
  id: string;
  stage: string;
  source: string | null;
  aiScore: number | null;
  callStatus: string | null;
  lastDisposition: string | null;
  nextFollowUpAt: string | null;
  updatedAt: string;
  contactName: string;
  contactPhone: string;
  projectName: string;
  projectId: string;
  assigneeName: string | null;
};

type SheetTab = LeadBucket | "ALL";

export function LeadsClient({
  leads,
  projects,
  role,
}: {
  leads: LeadRow[];
  projects: { id: string; name: string }[];
  role: Role;
}) {
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetTab>("ACTIVE_LEADS");
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [source, setSource] = useState("");
  const [projectId, setProjectId] = useState("");

  const annotated = useMemo(
    () =>
      leads.map((l) => ({
        ...l,
        bucket: classifyLeadBucket(l),
      })),
    [leads],
  );

  const counts = useMemo(() => {
    let active = 0;
    let followUp = 0;
    let waste = 0;
    for (const l of annotated) {
      if (l.bucket === "ACTIVE_LEADS") active += 1;
      else if (l.bucket === "FOLLOW_UP") followUp += 1;
      else waste += 1;
    }
    return { active, followUp, waste, all: annotated.length };
  }, [annotated]);

  const stages = useMemo(
    () => [...new Set(leads.map((l) => l.stage))].sort(),
    [leads],
  );
  const sources = useMemo(
    () =>
      [...new Set(leads.map((l) => l.source).filter(Boolean) as string[])].sort(),
    [leads],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return annotated.filter((l) => {
      if (sheet !== "ALL" && l.bucket !== sheet) return false;
      if (stage && l.stage !== stage) return false;
      if (source && l.source !== source) return false;
      if (projectId && l.projectId !== projectId) return false;
      if (!q) return true;
      return (
        l.contactName.toLowerCase().includes(q) ||
        l.projectName.toLowerCase().includes(q) ||
        (l.source?.toLowerCase().includes(q) ?? false) ||
        (l.lastDisposition?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [annotated, sheet, search, stage, source, projectId]);

  const showPhone = canViewUnmaskedPhone(role);

  const exportCsv = () => {
    const csv = toCsv(filtered, [
      { key: "contactName", header: "Contact" },
      { key: "contactPhone", header: "Phone" },
      { key: "projectName", header: "Project" },
      { key: "bucket", header: "Sheet" },
      { key: "stage", header: "Stage" },
      { key: "lastDisposition", header: "Last result" },
      {
        key: "nextFollowUpAt",
        header: "Next follow-up",
        format: (v) => (v ? formatDate(v as string, "dd MMM yyyy HH:mm") : ""),
      },
      { key: "source", header: "Source" },
      { key: "aiScore", header: "AI Score" },
      { key: "assigneeName", header: "Assignee" },
      { key: "updatedAt", header: "Updated", format: (v) => formatDate(v as string) },
    ]);
    downloadCsv(`leads-${sheet.toLowerCase()}`, csv, {
      entityType: "lead",
      label: `Leads (${sheet})`,
      rowCount: filtered.length,
    });
  };

  return (
    <>
      <PageHeader
        title="Leads"
        description="Cleanly separated into active leads, follow-ups, and waste/bad leads."
      />

      <MobileSectionTabs<SheetTab>
        className="mb-4"
        value={sheet}
        onChange={setSheet}
        items={[
          { id: "ACTIVE_LEADS", label: "Active Leads", count: counts.active },
          { id: "FOLLOW_UP", label: "Follow-ups", count: counts.followUp },
          { id: "WASTE", label: "Waste / Bad", count: counts.waste },
          { id: "ALL", label: "All", count: counts.all },
        ]}
      />

      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, project, source, outcome…"
        canExport={canExport(role)}
        onExport={exportCsv}
        filters={[
          {
            key: "stage",
            label: "Stage",
            value: stage,
            options: stages.map((s) => ({ label: s.replace(/_/g, " "), value: s })),
            onChange: setStage,
          },
          {
            key: "source",
            label: "Source",
            value: source,
            options: sources.map((s) => ({ label: s.replace(/_/g, " "), value: s })),
            onChange: setSource,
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
        onRowClick={(row) => router.push(`/leads/${row.id}`)}
        emptyTitle={
          sheet === "WASTE"
            ? "No waste/bad leads"
            : sheet === "FOLLOW_UP"
              ? "No leads waiting on follow-up"
              : "No leads in this sheet"
        }
        columns={[
          {
            key: "contact",
            header: "Contact",
            render: (r) => (
              <div>
                <p className="font-medium">{r.contactName}</p>
                <p className="text-xs text-muted">
                  {showPhone ? r.contactPhone : maskPhone(r.contactPhone)}
                </p>
              </div>
            ),
          },
          { key: "project", header: "Project", render: (r) => r.projectName },
          {
            key: "stage",
            header: "Stage",
            render: (r) => <StatusBadge status={r.stage} kind="lead" />,
          },
          {
            key: "result",
            header: sheet === "WASTE" ? "Reason" : "Last result",
            render: (r) =>
              r.lastDisposition ? (
                <Badge tone={r.bucket === "WASTE" ? "danger" : r.bucket === "FOLLOW_UP" ? "warning" : "neutral"}>
                  {r.lastDisposition.replace(/_/g, " ")}
                </Badge>
              ) : (
                "—"
              ),
          },
          {
            key: "followup",
            header: "Follow-up",
            render: (r) =>
              r.nextFollowUpAt ? formatDate(r.nextFollowUpAt, "dd MMM, h:mm a") : "—",
          },
          {
            key: "assignee",
            header: "Assignee",
            render: (r) => r.assigneeName ?? "Unassigned",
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
