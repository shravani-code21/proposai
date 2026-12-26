"use client";

import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { canExport } from "@/lib/rbac";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type AuditRow = {
  id: string;
  createdAt: string;
  action: string;
  entityType: string;
  entityId: string;
  userName: string;
};

export function AuditTable({ rows, viewerRole }: { rows: AuditRow[]; viewerRole: Role }) {
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  const entityTypes = useMemo(
    () => Array.from(new Set(rows.map((r) => r.entityType))).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (entityFilter && r.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        r.action.toLowerCase().includes(q) ||
        r.entityType.toLowerCase().includes(q) ||
        r.userName.toLowerCase().includes(q) ||
        r.entityId.toLowerCase().includes(q)
      );
    });
  }, [rows, search, entityFilter]);

  const columns: Column<AuditRow>[] = [
    { key: "time", header: "Time", render: (r) => r.createdAt },
    { key: "action", header: "Action", render: (r) => r.action },
    { key: "entity", header: "Entity", render: (r) => `${r.entityType} · ${r.entityId.slice(-8)}` },
    { key: "user", header: "User", render: (r) => r.userName },
  ];

  return (
    <>
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search audit log…"
        filters={[
          {
            key: "entity",
            label: "Entity",
            value: entityFilter,
            onChange: setEntityFilter,
            options: entityTypes.map((t) => ({ label: t, value: t })),
          },
        ]}
        canExport={canExport(viewerRole)}
        onExport={() =>
          downloadCsv(
            "audit-log",
            toCsv(filtered, [
              { key: "createdAt", header: "Time" },
              { key: "action", header: "Action" },
              { key: "entityType", header: "Entity type" },
              { key: "entityId", header: "Entity id" },
              { key: "userName", header: "User" },
            ]),
            { entityType: "audit_log", label: "Audit log", rowCount: filtered.length },
          )
        }
      />
      <DataTable columns={columns} rows={filtered} />
    </>
  );
}