import { prisma } from "@/lib/db";

export const OPEN_HOLD_STATUSES = ["ACTIVE", "PENDING_APPROVAL"];
export const DEFAULT_HOLD_HOURS = 48;
export const MAX_HOLD_HOURS = 7 * 24;

/** Put a held unit back on sale once no open hold remains on it. */
export async function releaseUnitIfFree(unitId: string) {
  const open = await prisma.unitHold.count({
    where: { unitId, status: { in: OPEN_HOLD_STATUSES } },
  });
  if (open > 0) return false;
  const res = await prisma.unit.updateMany({
    where: { id: unitId, status: "ON_HOLD" },
    data: { status: "AVAILABLE" },
  });
  return res.count > 0;
}

export function unitLabel(unit: {
  unitNumber: string;
  tower: { name: string; project?: { name: string } | null };
}) {
  return `${unit.tower.project ? `${unit.tower.project.name} · ` : ""}${unit.tower.name} · ${unit.unitNumber}`;
}
