"use client";

import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { StatusBadge } from "@/components/patterns/status-badge";

export type PaymentRow = {
  id: string;
  milestone: string;
  dueDate: string;
  amount: string;
  status: string;
};

export function PaymentsTable({ rows }: { rows: PaymentRow[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (status && r.status !== status) return false;
      if (!q) return true;
      return r.milestone.toLowerCase().includes(q);
    });
  }, [rows, search, status]);

  const columns: Column<PaymentRow>[] = [
    { key: "milestone", header: "Milestone", render: (r) => r.milestone },
    { key: "due", header: "Due", render: (r) => r.dueDate },
    { key: "amount", header: "Amount", render: (r) => r.amount },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <>
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search milestones…"
        filters={[
          {
            key: "status",
            label: "Status",
            value: status,
            onChange: setStatus,
            options: [
              { label: "Paid", value: "PAID" },
              { label: "Pending", value: "PENDING" },
            ],
          },
        ]}
      />
      <DataTable columns={columns} rows={filtered} />
    </>
  );
}