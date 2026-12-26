import { prisma } from "@/lib/db";
import type { Role } from "@/lib/rbac";

export const DEFAULT_SLA_MINUTES = 30;
export const HOT_SCORE = 75;

const POOL_ROLES: Record<string, Role[]> = {
  TELECALLERS: ["TELECALLER"],
  FIELD: ["FIELD_SALES"],
  MANAGERS: ["SALES_MANAGER"],
};

/** Project-specific rules win over tenant-wide ones; telecaller pools are the intake default. */
export async function findIntakeRule(tenantId: string, projectId: string) {
  const rules = await prisma.routingRule.findMany({
    where: { tenantId, isActive: true, OR: [{ projectId }, { projectId: null }] },
    orderBy: { updatedAt: "desc" },
  });
  const rank = (r: (typeof rules)[number]) =>
    (r.projectId ? 0 : 2) + (r.assignPool === "TELECALLERS" ? 0 : 1);
  return rules.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Active user in the pool with the fewest open leads. */
export async function pickLeastLoaded(tenantId: string, pool: string) {
  const roles = POOL_ROLES[pool] ?? POOL_ROLES.TELECALLERS;
  const users = await prisma.user.findMany({
    where: { tenantId, isActive: true, role: { in: roles } },
    select: { id: true, fullName: true },
    orderBy: { createdAt: "asc" },
  });
  if (users.length === 0) return null;

  const loads = await prisma.projectLead.groupBy({
    by: ["assignedToId"],
    where: {
      tenantId,
      assignedToId: { in: users.map((u) => u.id) },
      callStatus: { in: ["OPEN", "IN_PROGRESS"] },
    },
    _count: { _all: true },
  });
  const load = new Map(loads.map((l) => [l.assignedToId, l._count._all]));
  return [...users].sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0];
}

export async function routeNewLead(tenantId: string, projectId: string) {
  const rule = await findIntakeRule(tenantId, projectId);
  if (!rule) return { assignee: null, rule: null };
  const assignee = await pickLeastLoaded(tenantId, rule.assignPool);
  return { assignee, rule };
}

/** SLA per project, falling back to the tenant-wide rule, then the default. */
export async function slaMinutesByProject(tenantId: string) {
  const rules = await prisma.routingRule.findMany({
    where: { tenantId, isActive: true },
    orderBy: { updatedAt: "desc" },
    select: { projectId: true, slaMinutes: true, assignPool: true },
  });
  const global = rules.find((r) => !r.projectId && r.assignPool === "TELECALLERS") ??
    rules.find((r) => !r.projectId);
  const byProject = new Map<string, number>();
  for (const r of rules) {
    if (r.projectId && !byProject.has(r.projectId)) byProject.set(r.projectId, r.slaMinutes);
  }
  return (projectId: string) =>
    byProject.get(projectId) ?? global?.slaMinutes ?? DEFAULT_SLA_MINUTES;
}
