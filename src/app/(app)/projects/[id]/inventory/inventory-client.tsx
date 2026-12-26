"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/patterns/page-header";
import { DataToolbar } from "@/components/patterns/data-toolbar";
import { StatusBadge } from "@/components/patterns/status-badge";
import { formatCurrency } from "@/lib/format";
import { canExport } from "@/lib/rbac";
import { downloadCsv, toCsv } from "@/lib/export";
import type { Role } from "@/lib/rbac";

export type UnitRow = {
  id: string;
  unitNumber: string;
  floor: number | null;
  unitType: string | null;
  facing: string | null;
  status: string;
  basePrice: number | null;
  towerId: string;
  towerName: string;
};

export function InventoryClient({
  projectId,
  projectName,
  units,
  role,
}: {
  projectId: string;
  projectName: string;
  units: UnitRow[];
  role: Role;
}) {
  const [search, setSearch] = useState("");
  const [towerId, setTowerId] = useState("");
  const [status, setStatus] = useState("");
  const [unitType, setUnitType] = useState("");
  const [facing, setFacing] = useState("");

  const towers = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of units) map.set(u.towerId, u.towerName);
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [units]);

  const statuses = useMemo(
    () => [...new Set(units.map((u) => u.status))].sort(),
    [units],
  );
  const types = useMemo(
    () =>
      [...new Set(units.map((u) => u.unitType).filter(Boolean) as string[])].sort(),
    [units],
  );
  const facings = useMemo(
    () =>
      [...new Set(units.map((u) => u.facing).filter(Boolean) as string[])].sort(),
    [units],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      if (towerId && u.towerId !== towerId) return false;
      if (status && u.status !== status) return false;
      if (unitType && u.unitType !== unitType) return false;
      if (facing && u.facing !== facing) return false;
      if (!q) return true;
      return (
        u.unitNumber.toLowerCase().includes(q) ||
        u.towerName.toLowerCase().includes(q)
      );
    });
  }, [units, search, towerId, status, unitType, facing]);

  const byTower = useMemo(() => {
    const map = new Map<string, { name: string; floors: Map<number, UnitRow[]> }>();
    for (const u of filtered) {
      if (!map.has(u.towerId)) {
        map.set(u.towerId, { name: u.towerName, floors: new Map() });
      }
      const tower = map.get(u.towerId)!;
      const floor = u.floor ?? 0;
      if (!tower.floors.has(floor)) tower.floors.set(floor, []);
      tower.floors.get(floor)!.push(u);
    }
    for (const t of map.values()) {
      for (const [, list] of t.floors) {
        list.sort((a, b) => a.unitNumber.localeCompare(b.unitNumber));
      }
    }
    return [...map.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [filtered]);

  return (
    <>
      <PageHeader
        title={`${projectName} inventory`}
        description="Stacking plan by tower and floor."
        actions={
          <Link
            href={`/projects/${projectId}`}
            className="text-[13px] font-medium text-muted transition-colors hover:text-ink"
          >
            Project overview
          </Link>
        }
      />
      <DataToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search unit or tower…"
        canExport={canExport(role)}
        onExport={() => {
          downloadCsv(
            `${projectName}-inventory`,
            toCsv(filtered, [
              { key: "towerName", header: "Tower" },
              { key: "floor", header: "Floor" },
              { key: "unitNumber", header: "Unit" },
              { key: "unitType", header: "Config" },
              { key: "facing", header: "Facing" },
              { key: "status", header: "Status" },
              { key: "basePrice", header: "Base price", format: (v) => String(v ?? "") },
            ]),
            {
              entityType: "unit",
              label: `${projectName} inventory`,
              rowCount: filtered.length,
            },
          );
        }}
        filters={[
          {
            key: "tower",
            label: "Tower",
            value: towerId,
            options: towers.map((t) => ({ label: t.name, value: t.id })),
            onChange: setTowerId,
          },
          {
            key: "status",
            label: "Status",
            value: status,
            options: statuses.map((s) => ({ label: s, value: s })),
            onChange: setStatus,
          },
          {
            key: "type",
            label: "Config",
            value: unitType,
            options: types.map((t) => ({ label: t, value: t })),
            onChange: setUnitType,
          },
          {
            key: "facing",
            label: "Facing",
            value: facing,
            options: facings.map((f) => ({ label: f, value: f })),
            onChange: setFacing,
          },
        ]}
      />

      {byTower.length === 0 ? (
        <p className="text-sm text-muted">No units match your filters.</p>
      ) : (
        <div className="space-y-8">
          {byTower.map(([tid, tower]) => {
            const floors = [...tower.floors.entries()].sort((a, b) => b[0] - a[0]);
            return (
              <section key={tid}>
                <h2 className="mb-3 text-[15px] font-semibold text-ink">{tower.name}</h2>
                <div className="space-y-4">
                  {floors.map(([floor, floorUnits]) => (
                    <div key={floor}>
                      <p className="mb-2 text-[13px] text-muted">
                        Floor {floor === 0 ? "—" : floor}
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                        {floorUnits.map((unit) => (
                          <Link
                            key={unit.id}
                            href={`/projects/${projectId}/units/${unit.id}`}
                            className="rounded-[10px] border border-border bg-surface p-2.5 text-left text-xs transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-accent/35 hover:bg-accent-soft/40 active:scale-[0.97]"
                          >
                            <p className="font-medium text-ink">{unit.unitNumber}</p>
                            <p className="text-muted">{unit.unitType ?? "—"}</p>
                            <div className="mt-1.5">
                              <StatusBadge status={unit.status} kind="unit" />
                            </div>
                            <p className="mt-1 text-[10px] text-muted">
                              {formatCurrency(unit.basePrice, { compact: true })}
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}