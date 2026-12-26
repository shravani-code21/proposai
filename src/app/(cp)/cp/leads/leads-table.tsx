"use client";

import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { StatusBadge } from "@/components/patterns/status-badge";

export type CpLeadRow = {
  id: string;
  contact: string;
  project: string;
  stage: string;
  lockedAt: string;
  expiresAt: string | null;
};

export function CpLeadsTable({ rows }: { rows: CpLeadRow[] }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.contact.toLowerCase().includes(q) ||
        r.project.toLowerCase().includes(q) ||
        r.stage.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const columns: Column<CpLeadRow>[] = [
    { key: "contact", header: "Contact", render: (r) => r.contact },
    { key: "project", header: "Project", render: (r) => r.project },
    { key: "stage", header: "Stage", render: (r) => <StatusBadge status={r.stage} kind="lead" /> },
    { key: "locked", header: "Locked", render: (r) => r.lockedAt },
    { key: "expires", header: "Expires", render: (r) => r.expiresAt ?? "—" },
  ];

  return (
    <>
      <DataToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search leads…" />
      <DataTable columns={columns} rows={filtered} emptyTitle="No locked leads" />
    </>
  );
}