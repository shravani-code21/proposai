import { prisma } from "@/lib/db";
import { scoreLeadHeuristic } from "@/lib/integrations/ai-score";
import { notifyRoles, notifyUsers } from "@/lib/integrations/notify";
import { MANAGER_ROLES } from "@/lib/rbac";
import { HOT_SCORE, routeNewLead } from "@/lib/routing";

export type IngestLeadInput = {
  tenantId: string;
  projectId: string;
  fullName: string;
  phone: string;
  email?: string | null;
  city?: string | null;
  source: string;
  subSource?: string | null;
  notes?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  preferredUnit?: string | null;
  stage?: string | null;
  /** Skip auto-routing and assign directly. */
  assignedToId?: string | null;
  /** Batch callers send one summary via notifyIngestBatch instead. */
  notify?: boolean;
};

function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
  return `+${digits}`;
}

/** Upsert contact + create ProjectLead if new for project. Returns created lead id or null if skipped. */
export async function ingestLead(input: IngestLeadInput) {
  const phone = normalizePhone(input.phone);
  if (!phone || !input.fullName.trim()) {
    return { ok: false as const, reason: "invalid_name_or_phone" };
  }

  const project = await prisma.project.findFirst({
    where: { id: input.projectId, tenantId: input.tenantId },
  });
  if (!project) return { ok: false as const, reason: "project_not_found" };

  let contact = await prisma.contact.findFirst({
    where: { tenantId: input.tenantId, phone },
  });
  if (!contact) {
    contact = await prisma.contact.create({
      data: {
        tenantId: input.tenantId,
        fullName: input.fullName.trim(),
        phone,
        email: input.email || null,
        city: input.city || null,
        source: input.source,
      },
    });
  } else if ((input.email && !contact.email) || (input.city && !contact.city)) {
    contact = await prisma.contact.update({
      where: { id: contact.id },
      data: {
        email: contact.email || input.email || null,
        city: contact.city || input.city || null,
      },
    });
  }

  const existing = await prisma.projectLead.findFirst({
    where: {
      tenantId: input.tenantId,
      projectId: input.projectId,
      contactId: contact.id,
    },
  });
  if (existing) return { ok: true as const, skipped: true as const, leadId: existing.id };

  const score = scoreLeadHeuristic({
    source: input.source,
    budgetMax: input.budgetMax,
    preferredUnit: input.preferredUnit,
    notes: input.notes,
  });

  let assignedToId = input.assignedToId || null;
  let routedBy: string | null = null;
  if (!assignedToId) {
    const routed = await routeNewLead(input.tenantId, input.projectId);
    assignedToId = routed.assignee?.id ?? null;
    routedBy = routed.assignee ? (routed.rule?.name ?? null) : null;
  }

  const lead = await prisma.projectLead.create({
    data: {
      tenantId: input.tenantId,
      projectId: input.projectId,
      contactId: contact.id,
      stage: input.stage || "NEW",
      source: input.source,
      subSource: input.subSource || null,
      notes: input.notes || null,
      budgetMin: input.budgetMin ?? null,
      budgetMax: input.budgetMax ?? null,
      preferredUnit: input.preferredUnit || null,
      assignedToId,
      aiScore: score.score,
      aiScoreReason: score.reason,
      callStatus: "OPEN",
    },
  });

  if (routedBy) {
    await prisma.auditLog.create({
      data: {
        tenantId: input.tenantId,
        entityType: "project_lead",
        entityId: lead.id,
        action: "AUTO_ROUTED",
        metadata: JSON.stringify({ rule: routedBy, assignedToId }),
      },
    });
  }

  if (input.notify !== false) {
    const label = `${contact.fullName} · ${project.name} · ${input.source}`;
    if (lead.assignedToId) {
      await notifyUsers({
        tenantId: input.tenantId,
        userIds: [lead.assignedToId],
        type: "lead-assign",
        title: "New lead assigned",
        body: label,
        href: `/leads/${lead.id}`,
      });
    } else {
      await notifyRoles({
        tenantId: input.tenantId,
        roles: MANAGER_ROLES,
        type: "lead-unassigned",
        title: "Unassigned lead",
        body: `${label}. No routing rule could place it.`,
        href: `/leads/${lead.id}`,
      });
    }
    if (score.score >= HOT_SCORE) {
      await notifyRoles({
        tenantId: input.tenantId,
        roles: MANAGER_ROLES,
        type: "lead-hot",
        title: `Hot lead · score ${score.score}`,
        body: label,
        href: `/leads/${lead.id}`,
        dedupeKey: `hot:${lead.id}`,
        excludeUserIds: [lead.assignedToId],
      });
    }
  }

  return { ok: true as const, skipped: false as const, leadId: lead.id, assignedToId };
}

type IngestResult = Awaited<ReturnType<typeof ingestLead>>;

/** One alert per assignee for batch sources (imports, portal pulls) instead of one per lead. */
export async function notifyIngestBatch(input: {
  tenantId: string;
  projectId: string;
  sourceLabel: string;
  results: IngestResult[];
}) {
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { name: true },
  });
  const projectName = project?.name ?? "project";
  const perAssignee = new Map<string, number>();
  let unassigned = 0;
  for (const r of input.results) {
    if (!r.ok || r.skipped) continue;
    if (r.assignedToId) perAssignee.set(r.assignedToId, (perAssignee.get(r.assignedToId) ?? 0) + 1);
    else unassigned += 1;
  }

  for (const [userId, count] of perAssignee) {
    await notifyUsers({
      tenantId: input.tenantId,
      userIds: [userId],
      type: "lead-assign",
      title: `${count} new lead${count === 1 ? "" : "s"} assigned`,
      body: `${input.sourceLabel} · ${projectName}`,
      href: "/leads",
    });
  }
  if (unassigned > 0) {
    await notifyRoles({
      tenantId: input.tenantId,
      roles: MANAGER_ROLES,
      type: "lead-unassigned",
      title: `${unassigned} unassigned lead${unassigned === 1 ? "" : "s"}`,
      body: `${input.sourceLabel} · ${projectName}. Add a routing rule or assign them manually.`,
      href: "/leads",
    });
  }
}
