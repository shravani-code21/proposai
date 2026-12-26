import { format } from "date-fns";
import { prisma } from "@/lib/db";
import { messageCustomer } from "@/lib/customer-messages";
import { notifyRoles, notifyUsers } from "@/lib/integrations/notify";
import { releaseUnitIfFree } from "@/lib/inventory";
import { MANAGER_ROLES } from "@/lib/rbac";
import { slaMinutesByProject } from "@/lib/routing";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const OPEN_CALL = ["OPEN", "IN_PROGRESS"];
const OPEN_VISIT = ["SCHEDULED", "RESCHEDULED"];
const DIGEST_HOUR = 9;

type JobResult = Record<string, number>;

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

async function followUps(now: Date): Promise<JobResult> {
  // 1) 15-minute heads-up alert before scheduled follow-up time
  const dueSoon = await prisma.projectLead.findMany({
    where: {
      assignedToId: { not: null },
      callStatus: { in: OPEN_CALL },
      nextFollowUpAt: { gt: now, lte: new Date(now.getTime() + 15 * MIN) },
    },
    include: { contact: { select: { fullName: true } } },
    take: 300,
  });
  let sent = 0;
  for (const lead of dueSoon) {
    sent += await notifyUsers({
      tenantId: lead.tenantId,
      userIds: [lead.assignedToId],
      type: "followup-due",
      title: `Follow-up in 15 min · ${format(lead.nextFollowUpAt!, "h:mm a")}`,
      body: `${lead.contact.fullName}${lead.lastDisposition ? ` · last: ${lead.lastDisposition.replace(/_/g, " ").toLowerCase()}` : ""}`,
      href: `/leads/${lead.id}`,
      dedupeKey: `fu-15m:${lead.id}:${lead.nextFollowUpAt!.getTime()}`,
    });
  }

  // 2) Exact-time ("on that time") alert when the follow-up minute arrives
  const dueNow = await prisma.projectLead.findMany({
    where: {
      assignedToId: { not: null },
      callStatus: { in: OPEN_CALL },
      nextFollowUpAt: { gte: new Date(now.getTime() - 10 * MIN), lte: now },
    },
    include: { contact: { select: { fullName: true } } },
    take: 300,
  });
  for (const lead of dueNow) {
    sent += await notifyUsers({
      tenantId: lead.tenantId,
      userIds: [lead.assignedToId],
      type: "followup-due",
      title: `Call now · ${lead.contact.fullName}`,
      body: `Scheduled follow-up for ${format(lead.nextFollowUpAt!, "h:mm a")}${lead.lastDisposition ? ` (${lead.lastDisposition.replace(/_/g, " ").toLowerCase()})` : ""}.`,
      href: `/leads/${lead.id}`,
      dedupeKey: `fu-now:${lead.id}:${lead.nextFollowUpAt!.getTime()}`,
    });
  }

  // 3) Daily overdue digest if slipped by more than an hour
  const overdue = await prisma.projectLead.groupBy({
    by: ["tenantId", "assignedToId"],
    where: {
      assignedToId: { not: null },
      callStatus: { in: OPEN_CALL },
      nextFollowUpAt: { gte: new Date(now.getTime() - 3 * DAY), lte: new Date(now.getTime() - HOUR) },
    },
    _count: { _all: true },
  });
  const day = format(now, "yyyy-MM-dd");
  for (const row of overdue) {
    sent += await notifyUsers({
      tenantId: row.tenantId,
      userIds: [row.assignedToId],
      type: "followup-due",
      title: `${plural(row._count._all, "follow-up")} overdue`,
      body: "Callbacks slipped by more than an hour. Clear them from Follow-ups.",
      href: "/follow-ups",
      dedupeKey: `fu-over:${row.assignedToId}:${day}`,
    });
  }
  return { followUpAlerts: sent };
}

async function slaBreaches(now: Date): Promise<JobResult> {
  const fresh = await prisma.projectLead.findMany({
    where: {
      callStatus: "OPEN",
      attemptCount: 0,
      lastContactAt: null,
      createdAt: { gte: new Date(now.getTime() - 2 * DAY) },
    },
    include: { contact: { select: { fullName: true } } },
    take: 500,
  });
  if (fresh.length === 0) return { slaBreaches: 0 };

  const flagged = await prisma.auditLog.findMany({
    where: { action: "SLA_BREACH", entityId: { in: fresh.map((l) => l.id) } },
    select: { entityId: true },
  });
  const seen = new Set(flagged.map((f) => f.entityId));

  const slaCache = new Map<string, (projectId: string) => number>();
  const byTenant = new Map<string, typeof fresh>();
  for (const lead of fresh) {
    if (seen.has(lead.id)) continue;
    if (!slaCache.has(lead.tenantId)) {
      slaCache.set(lead.tenantId, await slaMinutesByProject(lead.tenantId));
    }
    const sla = slaCache.get(lead.tenantId)!(lead.projectId);
    if (lead.createdAt.getTime() + sla * MIN > now.getTime()) continue;
    byTenant.set(lead.tenantId, [...(byTenant.get(lead.tenantId) ?? []), lead]);
  }

  let total = 0;
  for (const [tenantId, leads] of byTenant) {
    total += leads.length;
    await prisma.auditLog.createMany({
      data: leads.map((l) => ({
        tenantId,
        entityType: "project_lead",
        entityId: l.id,
        action: "SLA_BREACH",
        metadata: JSON.stringify({ assignedToId: l.assignedToId, createdAt: l.createdAt }),
      })),
    });

    const perAssignee = new Map<string, typeof leads>();
    for (const l of leads) {
      if (l.assignedToId) perAssignee.set(l.assignedToId, [...(perAssignee.get(l.assignedToId) ?? []), l]);
    }
    for (const [userId, mine] of perAssignee) {
      await notifyUsers({
        tenantId,
        userIds: [userId],
        type: "sla-breach",
        title: mine.length === 1 ? "First call overdue" : `${mine.length} first calls overdue`,
        body: `${mine.slice(0, 3).map((l) => l.contact.fullName).join(", ")}${mine.length > 3 ? "…" : ""} still not called.`,
        href: mine.length === 1 ? `/leads/${mine[0].id}` : "/call-sheets",
      });
    }

    const names = leads.slice(0, 3).map((l) => l.contact.fullName).join(", ");
    const unassigned = leads.filter((l) => !l.assignedToId).length;
    await notifyRoles({
      tenantId,
      roles: MANAGER_ROLES,
      type: "sla-breach",
      title: `SLA breached on ${plural(leads.length, "new lead")}`,
      body: `${names}${leads.length > 3 ? "…" : ""}${unassigned ? ` · ${unassigned} unassigned` : ""}`,
      href: leads.length === 1 ? `/leads/${leads[0].id}` : "/leads",
    });
  }
  return { slaBreaches: total };
}

async function visitReminders(now: Date): Promise<JobResult> {
  const upcoming = await prisma.siteVisit.findMany({
    where: {
      status: { in: OPEN_VISIT },
      scheduledAt: { gt: now, lte: new Date(now.getTime() + DAY) },
    },
    include: {
      project: { select: { name: true, tenantId: true } },
      projectLead: { include: { contact: true } },
    },
  });

  let sent = 0;
  for (const v of upcoming) {
    const left = v.scheduledAt.getTime() - now.getTime();
    const kind = left <= 2 * HOUR ? "2h" : "24h";
    // Skip the day-before nudge for visits booked or moved in the last half hour.
    if (kind === "24h" && v.updatedAt.getTime() > now.getTime() - 30 * MIN) continue;
    const when = format(v.scheduledAt, kind === "2h" ? "h:mm a" : "EEE d MMM, h:mm a");
    const stamp = v.scheduledAt.getTime();

    sent += await notifyUsers({
      tenantId: v.project.tenantId,
      userIds: [v.userId, v.projectLead.assignedToId],
      type: "visit-reminder",
      title: kind === "2h" ? `Site visit at ${when}` : `Site visit tomorrow · ${when}`,
      body: `${v.projectLead.contact.fullName} · ${v.project.name}`,
      href: `/leads/${v.projectLeadId}`,
      dedupeKey: `visit-${kind}:${v.id}:${stamp}`,
    });

    await messageCustomer({
      tenantId: v.project.tenantId,
      phone: v.projectLead.contact.phone,
      template: "propos_visit_reminder",
      params: [v.projectLead.contact.fullName, v.project.name, when],
      entityType: "site_visit",
      entityId: v.id,
      action: `CUSTOMER_REMINDER_${kind.toUpperCase()}_${stamp}`,
      once: true,
    });
  }

  const pastDue = await prisma.siteVisit.findMany({
    where: {
      status: { in: OPEN_VISIT },
      scheduledAt: { lte: new Date(now.getTime() - 3 * HOUR), gte: new Date(now.getTime() - 3 * DAY) },
    },
    include: {
      project: { select: { name: true, tenantId: true } },
      projectLead: { include: { contact: { select: { fullName: true } } } },
    },
  });
  for (const v of pastDue) {
    sent += await notifyUsers({
      tenantId: v.project.tenantId,
      userIds: [v.userId],
      type: "visit-reminder",
      title: "Log site visit outcome",
      body: `${v.projectLead.contact.fullName} · ${format(v.scheduledAt, "d MMM, h:mm a")}. Mark it completed or no-show.`,
      href: `/leads/${v.projectLeadId}`,
      dedupeKey: `visit-fb:${v.id}:${v.scheduledAt.getTime()}`,
    });
  }
  return { visitReminders: sent };
}

async function holdExpiry(now: Date): Promise<JobResult> {
  const unitInclude = {
    unit: { include: { tower: { include: { project: { select: { name: true, tenantId: true } } } } } },
    projectLead: { include: { contact: { select: { fullName: true } } } },
  } as const;

  const expiring = await prisma.unitHold.findMany({
    where: { status: "ACTIVE", expiresAt: { gt: now, lte: new Date(now.getTime() + 2 * HOUR) } },
    include: unitInclude,
  });
  for (const h of expiring) {
    await notifyUsers({
      tenantId: h.unit.tower.project.tenantId,
      userIds: [h.userId],
      type: "hold-expiry",
      title: `Hold on ${h.unit.tower.name} · ${h.unit.unitNumber} ends ${format(h.expiresAt, "h:mm a")}`,
      body: `${h.projectLead?.contact.fullName ?? "No lead linked"} · ${h.unit.tower.project.name}. Book it or ask a manager to extend.`,
      href: `/projects/${h.unit.tower.projectId}/units/${h.unitId}`,
      dedupeKey: `hold-exp:${h.id}:${h.expiresAt.getTime()}`,
    });
  }

  const lapsed = await prisma.unitHold.findMany({
    where: { status: { in: ["ACTIVE", "PENDING_APPROVAL"] }, expiresAt: { lte: now } },
    include: unitInclude,
  });
  for (const h of lapsed) {
    await prisma.unitHold.update({
      where: { id: h.id },
      data: { status: "EXPIRED", releasedAt: now },
    });
    const freed = await releaseUnitIfFree(h.unitId);
    const tenantId = h.unit.tower.project.tenantId;
    await prisma.auditLog.create({
      data: {
        tenantId,
        entityType: "unit_hold",
        entityId: h.id,
        action: "AUTO_EXPIRED",
        metadata: JSON.stringify({ unitId: h.unitId, freed }),
      },
    });
    await notifyUsers({
      tenantId,
      userIds: [h.userId],
      type: "hold-expiry",
      title: `Hold expired · ${h.unit.tower.name} · ${h.unit.unitNumber}`,
      body: `${h.unit.tower.project.name}. ${freed ? "Unit is back on sale." : "Unit stays blocked by another hold."}`,
      href: `/projects/${h.unit.tower.projectId}/units/${h.unitId}`,
      dedupeKey: `hold-expired:${h.id}`,
    });
  }
  return { holdsExpired: lapsed.length };
}

async function dailyDigest(now: Date): Promise<JobResult> {
  if (now.getHours() < DIGEST_HOUR || now.getHours() >= 12) return { digests: 0 };
  const day = format(now, "yyyy-MM-dd");
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay.getTime() + DAY);
  const yesterday = new Date(startOfDay.getTime() - DAY);

  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      tenantId: { not: null },
      role: { notIn: ["BUYER", "EXTERNAL_CP", "SITE_ENGINEER", "CP_MANAGER"] },
    },
    select: { id: true, tenantId: true, role: true, fullName: true },
  });
  const done = await prisma.notificationEvent.findMany({
    where: { dedupeKey: { in: users.map((u) => `digest:${u.id}:${day}`) } },
    select: { userId: true },
  });
  const skip = new Set(done.map((d) => d.userId));

  let sent = 0;
  for (const u of users) {
    if (skip.has(u.id) || !u.tenantId) continue;
    const tenantId = u.tenantId;
    const lines: string[] = [];

    if (MANAGER_ROLES.includes(u.role as (typeof MANAGER_ROLES)[number])) {
      const [newLeads, unassigned, breaches, holds, discounts, visitsToday, tokens] = await Promise.all([
        prisma.projectLead.count({ where: { tenantId, createdAt: { gte: yesterday, lt: startOfDay } } }),
        prisma.projectLead.count({ where: { tenantId, assignedToId: null, callStatus: { in: OPEN_CALL } } }),
        prisma.auditLog.count({ where: { tenantId, action: "SLA_BREACH", createdAt: { gte: yesterday, lt: startOfDay } } }),
        prisma.unitHold.count({ where: { status: "PENDING_APPROVAL", unit: { tower: { project: { tenantId } } } } }),
        prisma.costSheet.count({ where: { status: "PENDING_APPROVAL", project: { tenantId } } }),
        prisma.siteVisit.count({ where: { project: { tenantId }, status: { in: OPEN_VISIT }, scheduledAt: { gte: startOfDay, lt: endOfDay } } }),
        prisma.booking.count({ where: { tenantId, status: "TOKEN_PENDING" } }),
      ]);
      lines.push(
        `${plural(newLeads, "new lead")} yesterday, ${unassigned} unassigned`,
        `${plural(breaches, "SLA breach")} yesterday`,
        `${plural(holds + discounts, "approval")} waiting`,
        `${plural(visitsToday, "site visit")} today, ${plural(tokens, "token")} awaiting confirmation`,
      );
    } else if (u.role === "ACCOUNTS") {
      const tokens = await prisma.booking.count({ where: { tenantId, status: "TOKEN_PENDING" } });
      if (tokens === 0) continue;
      lines.push(`${plural(tokens, "booking")} awaiting confirmation`);
    } else {
      const [open, dueToday, overdue, visitsToday] = await Promise.all([
        prisma.projectLead.count({ where: { tenantId, assignedToId: u.id, callStatus: { in: OPEN_CALL } } }),
        prisma.projectLead.count({ where: { tenantId, assignedToId: u.id, callStatus: { in: OPEN_CALL }, nextFollowUpAt: { gte: now, lt: endOfDay } } }),
        prisma.projectLead.count({ where: { tenantId, assignedToId: u.id, callStatus: { in: OPEN_CALL }, nextFollowUpAt: { lt: now } } }),
        prisma.siteVisit.count({ where: { userId: u.id, status: { in: OPEN_VISIT }, scheduledAt: { gte: startOfDay, lt: endOfDay } } }),
      ]);
      if (open + dueToday + overdue + visitsToday === 0) continue;
      lines.push(
        `${plural(open, "open lead")} in your queue`,
        `${plural(dueToday, "follow-up")} due today, ${overdue} overdue`,
        `${plural(visitsToday, "site visit")} today`,
      );
    }

    sent += await notifyUsers({
      tenantId,
      userIds: [u.id],
      type: "daily-digest",
      title: `Good morning, ${u.fullName.split(" ")[0]}`,
      body: lines.join("\n"),
      href: "/home",
      dedupeKey: `digest:${u.id}:${day}`,
    });
  }
  return { digests: sent };
}

const JOBS: [string, (now: Date) => Promise<JobResult>][] = [
  ["followUps", followUps],
  ["slaBreaches", slaBreaches],
  ["visitReminders", visitReminders],
  ["holdExpiry", holdExpiry],
  ["dailyDigest", dailyDigest],
];

const state = globalThis as unknown as {
  __proposJobsRunning?: boolean;
  __proposJobsTimer?: ReturnType<typeof setInterval>;
  __proposJobsLast?: { at: string; result: JobResult; errors: string[] };
};

/** Run every scheduled job once. Overlapping calls are skipped. */
export async function runScheduledJobs(now = new Date()) {
  if (state.__proposJobsRunning) return { skipped: true as const };
  state.__proposJobsRunning = true;
  const result: JobResult = {};
  const errors: string[] = [];
  try {
    for (const [name, job] of JOBS) {
      try {
        Object.assign(result, await job(now));
      } catch (e) {
        errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
        console.error(`[PropOS jobs] ${name} failed`, e);
      }
    }
  } finally {
    state.__proposJobsRunning = false;
  }
  state.__proposJobsLast = { at: now.toISOString(), result, errors };
  return { skipped: false as const, at: now.toISOString(), result, errors };
}

export function lastJobRun() {
  return state.__proposJobsLast ?? null;
}

export function startJobRunner(intervalMs = 60_000) {
  if (state.__proposJobsTimer) return;
  state.__proposJobsTimer = setInterval(() => void runScheduledJobs(), intervalMs);
  setTimeout(() => void runScheduledJobs(), 15_000);
  console.info(`[PropOS jobs] scheduler started (every ${Math.round(intervalMs / 1000)}s)`);
}
