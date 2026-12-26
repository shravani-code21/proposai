"use client";

import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { StatusBadge } from "@/components/patterns/status-badge";
import { canExport, canManageUsers } from "@/lib/rbac";
import { UserAccessActions, UserRoleSelect } from "./user-row-actions";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type UserRow = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  phone: string | null;
  isActive: boolean;
};

export function UsersTable({
  rows,
  viewerRole,
  viewerId,
  assignableRoles,
}: {
  rows: UserRow[];
  viewerRole: Role;
  viewerId: string;
  assignableRoles: Role[];
}) {
  const canManage = canManageUsers(viewerRole);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const roles = useMemo(
    () => Array.from(new Set(rows.map((r) => r.role))).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (roleFilter && r.role !== roleFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
      );
    });
  }, [rows, search, roleFilter]);

  const columns: Column<UserRow>[] = [
    { key: "name", header: "Name", render: (r) => r.fullName },
    { key: "email", header: "Email", render: (r) => r.email },
    {
      key: "role",
      header: "Role",
      render: (r) => (
        <UserRoleSelect
          userId={r.id}
          role={r.role}
          roles={assignableRoles}
          disabled={
            !canManage ||
            r.id === viewerId ||
            (r.role === "SUPER_ADMIN" && viewerRole !== "SUPER_ADMIN")
          }
        />
      ),
    },
    { key: "phone", header: "Phone", render: (r) => r.phone ?? "—" },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.isActive ? "ACTIVE" : "INACTIVE"} />,
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "text-right",
            render: (r: UserRow) =>
              r.role === "SUPER_ADMIN" && viewerRole !== "SUPER_ADMIN" ? null : (
                <UserAccessActions userId={r.id} isActive={r.isActive} isSelf={r.id === viewerId} />
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search users…"
        filters={[
          {
            key: "role",
            label: "Role",
            value: roleFilter,
            onChange: setRoleFilter,
            options: roles.map((role) => ({ label: role, value: role })),
          },
        ]}
        canExport={canExport(viewerRole)}
        onExport={() =>
          downloadCsv(
            "users-export",
            toCsv(filtered, [
              { key: "fullName", header: "Name" },
              { key: "email", header: "Email" },
              { key: "role", header: "Role" },
              { key: "phone", header: "Phone" },
              { key: "isActive", header: "Active", format: (v) => (v ? "yes" : "no") },
            ]),
            { entityType: "user", label: "Users", rowCount: filtered.length },
          )
        }
      />
      <DataTable columns={columns} rows={filtered} emptyTitle="No users match" />
    </>
  );
}