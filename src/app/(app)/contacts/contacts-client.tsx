"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { InteractiveDataTable as DataTable } from "@/components/patterns/data-table-client";
import { canExport, canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { formatDate } from "@/lib/format";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type ContactRow = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  city: string | null;
  source: string | null;
  leadCount: number;
  updatedAt: string;
};

export function ContactsClient({
  contacts,
  role,
}: {
  contacts: ContactRow[];
  role: Role;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");

  const sources = useMemo(
    () =>
      [...new Set(contacts.map((c) => c.source).filter(Boolean) as string[])].sort(),
    [contacts],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (source && c.source !== source) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false) ||
        (c.city?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [contacts, search, source]);

  const showPhone = canViewUnmaskedPhone(role);

  return (
    <>
      <PageHeader title="Contacts" description="Central directory of buyers and prospects." />
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, phone, email…"
        canExport={canExport(role)}
        onExport={() => {
          downloadCsv(
            "contacts",
            toCsv(filtered, [
              { key: "fullName", header: "Name" },
              { key: "phone", header: "Phone" },
              { key: "email", header: "Email" },
              { key: "city", header: "City" },
              { key: "source", header: "Source" },
              { key: "leadCount", header: "Leads" },
            ]),
            { entityType: "contact", label: "Contacts", rowCount: filtered.length },
          );
        }}
        filters={[
          {
            key: "source",
            label: "Source",
            value: source,
            options: sources.map((s) => ({ label: s.replace(/_/g, " "), value: s })),
            onChange: setSource,
          },
        ]}
      />
      <DataTable
        rows={filtered}
        onRowClick={(r) => router.push(`/contacts/${r.id}`)}
        columns={[
          { key: "name", header: "Name", render: (r) => r.fullName },
          {
            key: "phone",
            header: "Phone",
            render: (r) => (showPhone ? r.phone : maskPhone(r.phone)),
          },
          { key: "email", header: "Email", render: (r) => r.email ?? "—" },
          { key: "city", header: "City", render: (r) => r.city ?? "—" },
          { key: "leads", header: "Leads", render: (r) => String(r.leadCount) },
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