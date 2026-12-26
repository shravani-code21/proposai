"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/patterns/page-header";
import { DataTable, type Column } from "@/components/patterns/data-table";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/patterns/status-badge";

type SnagRow = { id: string; area: string; issue: string; status: string };

const STORAGE_KEY = "propos_buyer_snags";

const SEED: SnagRow[] = [
  { id: "1", area: "Living room", issue: "Paint touch-up near balcony door", status: "PENDING" },
  { id: "2", area: "Kitchen", issue: "Soft-close hinge adjustment", status: "SCHEDULED" },
];

export default function BuyerSnaggingPage() {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<SnagRow[]>(SEED);
  const [hydrated, setHydrated] = useState(false);
  const [area, setArea] = useState("");
  const [issue, setIssue] = useState("");

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SnagRow[];
          if (Array.isArray(parsed) && parsed.length) setRows(parsed);
        }
      } catch {
        /* ignore */
      }
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  }, [rows, hydrated]);

  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return r.area.toLowerCase().includes(q) || r.issue.toLowerCase().includes(q);
  });

  const columns: Column<SnagRow>[] = [
    { key: "area", header: "Area", render: (r) => r.area },
    { key: "issue", header: "Issue", render: (r) => r.issue },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <>
      <PageHeader title="Snagging" description="Log defects before possession handover." />
      <PageSection title="Raise a snag">
        <ListPanel className="p-3 sm:p-4">
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!area.trim() || !issue.trim()) return;
              setRows((prev) => [
                {
                  id: String(Date.now()),
                  area: area.trim(),
                  issue: issue.trim(),
                  status: "PENDING",
                },
                ...prev,
              ]);
              setArea("");
              setIssue("");
            }}
          >
            <Input placeholder="Area" value={area} onChange={(e) => setArea(e.target.value)} />
            <Input
              placeholder="Describe issue"
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
            />
            <Button type="submit" variant="accent">
              Raise snag
            </Button>
          </form>
        </ListPanel>
      </PageSection>
      <PageSection title="Your snags">
        <DataToolbar search={search} onSearchChange={setSearch} />
        <DataTable columns={columns} rows={filtered} />
      </PageSection>
    </>
  );
}
