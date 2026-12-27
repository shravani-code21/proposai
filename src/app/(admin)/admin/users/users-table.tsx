"use client";

import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { PaginationBar } from "@/components/patterns/pagination-bar";
import { StatusBadge } from "@/components/patterns/status-badge";
import { UserAvatar } from "@/components/ui/avatar";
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
  passwordChangedAt?: Date | string | null;
  profileEditedAt?: Date | string | null;
  avatarUrl?: string | null;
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
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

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
    {
      key: "name",
      header: "Name",
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar name={r.fullName} src={r.avatarUrl} size="sm" />
          <span className="font-medium text-ink">{r.fullName}</span>
        </div>
      ),
    },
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
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={r.isActive ? "ACTIVE" : "INACTIVE"} />
          {r.isActive && !r.passwordChangedAt ? (
            <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning">
              Temp password
            </span>
          ) : null}
          {r.isActive && (!r.phone || !r.profileEditedAt) ? (
            <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-[10px] font-semibold text-muted">
              Profile pending
            </span>
          ) : null}
        </div>
      ),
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

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const pagedRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  return (
    <>
      <DataToolbar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search users…"
        filters={[
          {
            key: "role",
            label: "Role",
            value: roleFilter,
            onChange: (v) => {
              setRoleFilter(v);
              setPage(1);
            },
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
      <DataTable columns={columns} rows={pagedRows} emptyTitle="No users match" />
      <PaginationBar page={safePage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
    </>
  );
}