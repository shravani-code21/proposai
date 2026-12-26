"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { DataTable } from "@/components/patterns/data-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { canExport, isManagerRole } from "@/lib/rbac";
import { DecisionActions } from "@/components/inventory/decision-actions";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type BookingRow = {
  id: string;
  contactName: string;
  projectId: string;
  projectName: string;
  unitId: string;
  unitLabel: string;
  status: string;
  tokenNumber: string | null;
  bookingAmount: number | null;
  bookedAt: string;
  executiveName: string | null;
  cancelReason: string | null;
};

export function BookingsClient({
  bookings,
  projects,
  role,
}: {
  bookings: BookingRow[];
  projects: { id: string; name: string }[];
  role: Role;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [projectId, setProjectId] = useState("");
  const canConfirm = isManagerRole(role) || role === "ACCOUNTS";
  const canCancel = isManagerRole(role);
  const pending = bookings.filter((b) => b.status === "TOKEN_PENDING").length;

  const statuses = useMemo(
    () => [...new Set(bookings.map((b) => b.status))].sort(),
    [bookings],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (status && b.status !== status) return false;
      if (projectId && b.projectId !== projectId) return false;
      if (!q) return true;
      return (
        b.contactName.toLowerCase().includes(q) ||
        b.projectName.toLowerCase().includes(q) ||
        (b.tokenNumber?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [bookings, search, status, projectId]);

  return (
    <>
      <PageHeader
        title="Bookings"
        description={
          pending > 0
            ? `${pending} token${pending === 1 ? "" : "s"} awaiting confirmation. New bookings start from a lead page.`
            : "Token and agreement bookings across projects. New bookings start from a lead page."
        }
      />
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        canExport={canExport(role)}
        onExport={() =>
          downloadCsv(
            "bookings",
            toCsv(filtered, [
              { key: "contactName", header: "Contact" },
              { key: "projectName", header: "Project" },
              { key: "unitLabel", header: "Unit" },
              { key: "status", header: "Status" },
              { key: "tokenNumber", header: "Token" },
              { key: "bookingAmount", header: "Amount" },
              { key: "bookedAt", header: "Booked", format: (v) => formatDate(v as string) },
            ]),
            { entityType: "booking", label: "Bookings", rowCount: filtered.length },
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
        columns={[
          { key: "contact", header: "Contact", render: (r) => r.contactName },
          { key: "project", header: "Project", render: (r) => r.projectName },
          {
            key: "unit",
            header: "Unit",
            render: (r) => (
              <Link
                href={`/projects/${r.projectId}/units/${r.unitId}`}
                className="text-accent hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {r.unitLabel}
              </Link>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (r) => <StatusBadge status={r.status} />,
          },
          { key: "token", header: "Token", render: (r) => r.tokenNumber ?? "—" },
          {
            key: "amount",
            header: "Amount",
            render: (r) => formatCurrency(r.bookingAmount),
          },
          {
            key: "booked",
            header: "Booked",
            className: "text-muted",
            render: (r) => formatDate(r.bookedAt),
          },
          ...(canConfirm || canCancel
            ? [
                {
                  key: "actions",
                  header: "",
                  className: "text-right",
                  render: (r: BookingRow) =>
                    r.status === "CANCELLED" ? (
                      <span className="text-[12px] text-muted">{r.cancelReason ?? ""}</span>
                    ) : (
                      <DecisionActions
                        url={`/api/bookings/${r.id}`}
                        actions={[
                          ...(r.status === "TOKEN_PENDING" && canConfirm
                            ? [{ id: "confirm", label: "Confirm", variant: "accent" as const, body: { action: "confirm" } }]
                            : []),
                          ...(canCancel
                            ? [
                                {
                                  id: "cancel",
                                  label: "Cancel",
                                  variant: "ghost" as const,
                                  body: { action: "cancel" },
                                  note: "required" as const,
                                  noteKey: "reason",
                                  notePlaceholder: "Cancellation reason",
                                },
                              ]
                            : []),
                        ]}
                      />
                    ),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}