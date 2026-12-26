"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { DataTable } from "@/components/patterns/data-table";
import { Badge } from "@/components/ui/badge";
import { canExport, canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { formatPercent } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type ChannelPartnerRow = {
  id: string;
  firmName: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  commissionRate: number | null;
  isActive: boolean;
  lockCount: number;
};

export function ChannelPartnersClient({
  partners,
  role,
}: {
  partners: ChannelPartnerRow[];
  role: Role;
}) {
  const [search, setSearch] = useState("");
  const [activeOnly, setActiveOnly] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      if (activeOnly === "active" && !p.isActive) return false;
      if (activeOnly === "inactive" && p.isActive) return false;
      if (!q) return true;
      return (
        p.firmName.toLowerCase().includes(q) ||
        (p.contactPerson?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [partners, search, activeOnly]);

  const showPhone = canViewUnmaskedPhone(role);

  return (
    <>
      <PageHeader
        title="Channel partners"
        description="Broker firms and CP lead locks in your network."
      />
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        canExport={canExport(role)}
        onExport={() =>
          downloadCsv(
            "channel-partners",
            toCsv(filtered, [
              { key: "firmName", header: "Firm" },
              { key: "contactPerson", header: "Contact" },
              { key: "phone", header: "Phone" },
              { key: "email", header: "Email" },
              { key: "commissionRate", header: "Commission %" },
              { key: "lockCount", header: "Lead locks" },
            ]),
            { entityType: "channel_partner", label: "Channel partners", rowCount: filtered.length },
          )
        }
        filters={[
          {
            key: "active",
            label: "Status",
            value: activeOnly,
            options: [
              { label: "Active only", value: "active" },
              { label: "Inactive only", value: "inactive" },
            ],
            onChange: setActiveOnly,
          },
        ]}
      />
      <DataTable
        rows={filtered}
        columns={[
          { key: "firm", header: "Firm", render: (r) => r.firmName },
          { key: "person", header: "Contact", render: (r) => r.contactPerson ?? "—" },
          {
            key: "phone",
            header: "Phone",
            render: (r) => (showPhone ? r.phone : maskPhone(r.phone)),
          },
          { key: "email", header: "Email", render: (r) => r.email ?? "—" },
          {
            key: "rate",
            header: "Commission",
            render: (r) => formatPercent(r.commissionRate != null ? r.commissionRate * 100 : null),
          },
          {
            key: "status",
            header: "Status",
            render: (r) => (
              <Badge tone={r.isActive ? "success" : "neutral"}>
                {r.isActive ? "Active" : "Inactive"}
              </Badge>
            ),
          },
          { key: "locks", header: "Locks", render: (r) => String(r.lockCount) },
        ]}
      />
    </>
  );
}