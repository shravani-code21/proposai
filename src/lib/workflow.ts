import { prisma } from "@/lib/db";
import type { ApiUser } from "@/lib/api-auth";
import { isManagerRole } from "@/lib/rbac";

export const LEAD_STAGES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SITE_VISIT",
  "NEGOTIATION",
  "TOKEN",
  "BOOKED",
  "LOST",
] as const;

/** Move a lead forward to `target`; never backwards, except reviving a LOST lead. */
export function advancedStage(current: string, target: (typeof LEAD_STAGES)[number]) {
  if (current === "LOST") return target;
  const from = LEAD_STAGES.indexOf(current as (typeof LEAD_STAGES)[number]);
  const to = LEAD_STAGES.indexOf(target);
  return from === -1 || to > from ? target : current;
}

/** Tenant-scoped lead lookup; telecallers may only act on leads assigned to them. */
export async function findLeadForUser(user: ApiUser, leadId: string) {
  if (!user.tenantId) return null;
  const lead = await prisma.projectLead.findFirst({
    where: { id: leadId, tenantId: user.tenantId },
    include: {
      contact: true,
      project: { select: { id: true, name: true, address: true, city: true } },
    },
  });
  if (!lead) return null;
  if (user.role === "TELECALLER" && lead.assignedToId && lead.assignedToId !== user.id) {
    return null;
  }
  return lead;
}

export function canActOnOwnedRecord(user: ApiUser, ownerIds: (string | null | undefined)[]) {
  return isManagerRole(user.role) || ownerIds.includes(user.id);
}

export async function audit(
  user: ApiUser,
  entityType: string,
  entityId: string,
  action: string,
  metadata?: Record<string, unknown>,
) {
  if (!user.tenantId) return;
  await prisma.auditLog.create({
    data: {
      tenantId: user.tenantId,
      userId: user.id,
      entityType,
      entityId,
      action,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}
