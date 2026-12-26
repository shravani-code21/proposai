import { format, startOfDay, subDays } from "date-fns";
import { prisma } from "@/lib/db";

const STAGE_LABEL: Record<string, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  SITE_VISIT: "Site visit",
  NEGOTIATION: "Negotiation",
  TOKEN: "Token",
  BOOKED: "Booked",
  LOST: "Lost",
};

function labelize(value: string | null | undefined) {
  if (!value) return "Unknown";
  return STAGE_LABEL[value] ?? value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export function lastNDays(days: number) {
  const today = startOfDay(new Date());
  return Array.from({ length: days }, (_, i) => {
    const date = subDays(today, days - 1 - i);
    return { key: format(date, "yyyy-MM-dd"), name: format(date, "dd MMM"), date };
  });
}

export async function loadOpsDashboard(input: {
  tenantId: string;
  userId: string;
  role: string;
  projectId: string | null;
}) {
  const tenantWhere = { tenantId: input.tenantId };
  const projectFilter = input.projectId ? { projectId: input.projectId } : {};
  const mine = input.role === "TELECALLER" ? { assignedToId: input.userId } : {};
  const leadWhere = { ...tenantWhere, ...projectFilter, ...mine };
  const today = startOfDay(new Date());
  const tomorrow = new Date(today.getTime() + 86400000);
  const days = lastNDays(14);
  const rangeStart = days[0].date;

  const [
    stageGroups,
    sourceGroups,
    unitGroups,
    bookingGroups,
    visitGroups,
    dispositionGroups,
    leads,
    calls,
    visits,
    closures,
    followUpsDue,
    visitsToday,
    pendingHolds,
    pendingDiscounts,
    tokensPending,
    overdueFollowUps,
    bookedCount,
  ] = await Promise.all([
    prisma.projectLead.groupBy({ by: ["stage"], where: leadWhere, _count: { _all: true } }),
    prisma.projectLead.groupBy({ by: ["source"], where: leadWhere, _count: { _all: true } }),
    prisma.unit.groupBy({
      by: ["status"],
      where: {
        tower: {
          project: {
            tenantId: input.tenantId,
            ...(input.projectId ? { id: input.projectId } : {}),
          },
        },
      },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["status"],
      where: { ...tenantWhere, ...projectFilter },
      _count: { _all: true },
    }),
    prisma.siteVisit.groupBy({
      by: ["status"],
      where: {
        ...(input.projectId ? { projectId: input.projectId } : { project: tenantWhere }),
        ...(input.role === "FIELD_SALES" || input.role === "TELECALLER" ? { userId: input.userId } : {}),
      },
      _count: { _all: true },
    }),
    prisma.projectLead.groupBy({
      by: ["lastDisposition"],
      where: { ...leadWhere, lastDisposition: { not: null } },
      _count: { _all: true },
    }),
    prisma.projectLead.findMany({
      where: { ...leadWhere, createdAt: { gte: rangeStart } },
      select: { createdAt: true },
    }),
    prisma.callLog.findMany({
      where: {
        calledAt: { gte: rangeStart },
        ...(input.role === "TELECALLER"
          ? { userId: input.userId }
          : { projectLead: leadWhere }),
      },
      select: { calledAt: true },
    }),
    prisma.siteVisit.findMany({
      where: {
        scheduledAt: { gte: rangeStart },
        ...(input.projectId ? { projectId: input.projectId } : { project: tenantWhere }),
        ...(input.role === "FIELD_SALES" || input.role === "TELECALLER" ? { userId: input.userId } : {}),
      },
      select: { scheduledAt: true },
    }),
    prisma.booking.findMany({
      where: {
        ...tenantWhere,
        ...projectFilter,
        status: { not: "CANCELLED" },
        OR: [{ confirmedAt: { gte: rangeStart } }, { bookedAt: { gte: rangeStart } }],
      },
      select: { confirmedAt: true, bookedAt: true, status: true },
    }),
    prisma.projectLead.count({
      where: {
        ...leadWhere,
        callStatus: { in: ["OPEN", "IN_PROGRESS"] },
        nextFollowUpAt: { gte: today, lt: tomorrow },
      },
    }),
    prisma.siteVisit.count({
      where: {
        scheduledAt: { gte: today, lt: tomorrow },
        status: { in: ["SCHEDULED", "RESCHEDULED"] },
        ...(input.projectId ? { projectId: input.projectId } : { project: tenantWhere }),
        ...(input.role === "FIELD_SALES" || input.role === "TELECALLER" ? { userId: input.userId } : {}),
      },
    }),
    prisma.unitHold.count({
      where: {
        status: "PENDING_APPROVAL",
        unit: { tower: { project: { tenantId: input.tenantId, ...(input.projectId ? { id: input.projectId } : {}) } } },
      },
    }),
    prisma.costSheet.count({
      where: {
        status: "PENDING_APPROVAL",
        project: { tenantId: input.tenantId, ...(input.projectId ? { id: input.projectId } : {}) },
      },
    }),
    prisma.booking.count({
      where: { ...tenantWhere, ...projectFilter, status: "TOKEN_PENDING" },
    }),
    prisma.projectLead.count({
      where: {
        ...leadWhere,
        callStatus: { in: ["OPEN", "IN_PROGRESS"] },
        nextFollowUpAt: { lt: today },
      },
    }),
    prisma.booking.count({
      where: { ...tenantWhere, ...projectFilter, status: "BOOKED" },
    }),
  ]);

  const activity = days.map((day) => ({
    name: day.name,
    leads: leads.filter((row) => format(row.createdAt, "yyyy-MM-dd") === day.key).length,
    calls: calls.filter((row) => format(row.calledAt, "yyyy-MM-dd") === day.key).length,
    visits: visits.filter((row) => format(row.scheduledAt, "yyyy-MM-dd") === day.key).length,
    closures: closures.filter((row) => {
      const stamp = row.status === "BOOKED" && row.confirmedAt ? row.confirmedAt : row.bookedAt;
      return format(stamp, "yyyy-MM-dd") === day.key;
    }).length,
  }));

  return {
    stages: stageGroups.map((g) => ({ name: labelize(g.stage), value: g._count._all })),
    sources: sourceGroups.map((g) => ({ name: labelize(g.source), value: g._count._all })),
    inventory: unitGroups.map((g) => ({ name: labelize(g.status), value: g._count._all })),
    bookings: bookingGroups.map((g) => ({ name: labelize(g.status), value: g._count._all })),
    visits: visitGroups.map((g) => ({ name: labelize(g.status), value: g._count._all })),
    dispositions: dispositionGroups
      .filter((g) => g.lastDisposition)
      .map((g) => ({ name: labelize(g.lastDisposition), value: g._count._all })),
    activity,
    today: {
      followUpsDue,
      overdueFollowUps,
      visitsToday,
      pendingHolds,
      pendingDiscounts,
      tokensPending,
      bookedCount,
    },
  };
}
