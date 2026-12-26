import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/duplicate-leads";
import { formatDate } from "@/lib/format";
import { notifyUsers } from "@/lib/integrations/notify";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canUpdateLead } from "@/lib/rbac";
import { findLeadForUser } from "@/lib/workflow";

const ALLOWED_CALLER_ROLES = [
  "TELECALLER",
  "SALES_MANAGER",
  "FIELD_SALES",
  "PROJECT_HEAD",
  "DIRECTOR",
  "SUPER_ADMIN",
] as const;

const transferSchema = z.object({
  targetProjectId: z.string().min(1),
  targetCallerId: z.string().min(1),
  note: z.string().optional().nullable(),
  sourceCallSheetItemId: z.string().optional().nullable(),
  addToTodaySheet: z.boolean().optional(),
});

function appendNotes(existing: string | null | undefined, addition: string | null) {
  if (!addition) return existing ?? null;
  const base = existing?.trim();
  return base ? `${base}\n${addition}` : addition;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();
  if (!canUpdateLead(user.role) && !isManagerOpsRole(user.role)) return forbidden();

  const { id } = await context.params;
  const parsed = transferSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const {
    targetProjectId,
    targetCallerId,
    note,
    sourceCallSheetItemId,
    addToTodaySheet,
  } = parsed.data;

  const sourceLead = await findLeadForUser(user, id);
  if (!sourceLead) return notFound("Lead not found");

  const tenantId = user.tenantId;

  const [targetProject, targetCaller] = await Promise.all([
    prisma.project.findFirst({
      where: { id: targetProjectId, tenantId },
      select: { id: true, name: true },
    }),
    prisma.user.findFirst({
      where: {
        id: targetCallerId,
        tenantId,
        isActive: true,
        role: { in: [...ALLOWED_CALLER_ROLES] },
      },
      select: { id: true, fullName: true, role: true },
    }),
  ]);

  if (!targetProject) return notFound("Target project not found");
  if (!targetCaller) return notFound("Target caller not found");

  const now = new Date();
  const trimmedNote = note?.trim() || null;
  const sameProject = targetProject.id === sourceLead.projectId;
  const oldCallerId = sourceLead.assignedToId;
  const callerChanged = oldCallerId !== targetCaller.id || !sameProject;
  const transferNote = trimmedNote
    ? `Transferred to ${targetCaller.fullName} (${targetProject.name}): ${trimmedNote}`
    : `Transferred to ${targetCaller.fullName} (${targetProject.name})`;

  const result = await prisma.$transaction(async (tx) => {
    let targetLeadId: string;

    if (sameProject) {
      const updated = await tx.projectLead.update({
        where: { id: sourceLead.id },
        data: {
          assignedToId: targetCaller.id,
          assignedAt: now,
          ...(trimmedNote
            ? {
                notes: appendNotes(
                  sourceLead.notes,
                  `Transfer note (${targetCaller.fullName}): ${trimmedNote}`,
                ),
              }
            : {}),
        },
        select: { id: true },
      });
      targetLeadId = updated.id;
    } else {
      const existingTarget = await tx.projectLead.findFirst({
        where: {
          tenantId,
          projectId: targetProject.id,
          contactId: sourceLead.contactId,
        },
        select: { id: true, callStatus: true, notes: true },
      });

      const incomingLine = trimmedNote
        ? `Transferred from ${sourceLead.project.name} by ${user.fullName}: ${trimmedNote}`
        : `Transferred from ${sourceLead.project.name} by ${user.fullName}`;

      if (existingTarget) {
        const updated = await tx.projectLead.update({
          where: { id: existingTarget.id },
          data: {
            assignedToId: targetCaller.id,
            assignedAt: now,
            callStatus: ["OPEN", "IN_PROGRESS"].includes(existingTarget.callStatus)
              ? existingTarget.callStatus
              : "OPEN",
            notes: appendNotes(existingTarget.notes, incomingLine),
          },
          select: { id: true },
        });
        targetLeadId = updated.id;
      } else {
        const created = await tx.projectLead.create({
          data: {
            tenantId,
            projectId: targetProject.id,
            contactId: sourceLead.contactId,
            source: sourceLead.source,
            subSource: sourceLead.subSource,
            budgetMin: sourceLead.budgetMin,
            budgetMax: sourceLead.budgetMax,
            preferredUnit: sourceLead.preferredUnit,
            notes: appendNotes(sourceLead.notes, incomingLine),
            aiScore: sourceLead.aiScore,
            assignedToId: targetCaller.id,
            assignedAt: now,
            callStatus: "OPEN",
          },
          select: { id: true },
        });
        targetLeadId = created.id;
      }
    }

    const affectedSheetIds = new Set<string>();

    if (sourceCallSheetItemId) {
      const sourceItem = await tx.callSheetItem.findFirst({
        where: {
          id: sourceCallSheetItemId,
          projectLeadId: sourceLead.id,
          callSheet: { tenantId },
        },
        select: { id: true, callSheetId: true },
      });
      if (sourceItem) {
        await tx.callSheetItem.update({
          where: { id: sourceItem.id },
          data: {
            status: "SKIPPED",
            notes: transferNote,
            completedAt: now,
          },
        });
        affectedSheetIds.add(sourceItem.callSheetId);
      }
    }

    if (callerChanged && oldCallerId) {
      const oldCallerItems = await tx.callSheetItem.findMany({
        where: {
          projectLeadId: sourceLead.id,
          status: { in: ["PENDING", "OPEN"] },
          callSheet: {
            tenantId,
            assignedToId: oldCallerId,
          },
          ...(sourceCallSheetItemId ? { id: { not: sourceCallSheetItemId } } : {}),
        },
        select: { id: true, callSheetId: true },
      });

      if (oldCallerItems.length > 0) {
        await tx.callSheetItem.updateMany({
          where: { id: { in: oldCallerItems.map((i) => i.id) } },
          data: {
            status: "SKIPPED",
            notes: transferNote,
            completedAt: now,
          },
        });
        for (const item of oldCallerItems) {
          affectedSheetIds.add(item.callSheetId);
        }
      }
    }

    for (const sheetId of affectedSheetIds) {
      const remaining = await tx.callSheetItem.count({
        where: { callSheetId: sheetId, status: { in: ["PENDING", "OPEN"] } },
      });
      if (remaining === 0) {
        await tx.callSheet.updateMany({
          where: { id: sheetId, status: { not: "COMPLETED" } },
          data: { status: "COMPLETED" },
        });
      }
    }

    let todaySheet: { id: string; name: string } | null = null;
    if (addToTodaySheet) {
      const todayStart = startOfDay(now);
      const todayEnd = endOfDay(now);

      let sheet = await tx.callSheet.findFirst({
        where: {
          tenantId,
          projectId: targetProject.id,
          assignedToId: targetCaller.id,
          status: "ACTIVE",
          allottedDate: { gte: todayStart, lte: todayEnd },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      });

      if (!sheet) {
        sheet = await tx.callSheet.create({
          data: {
            tenantId,
            projectId: targetProject.id,
            name: `Transfers · ${formatDate(todayStart, "dd MMM yyyy")}`,
            description: `Transferred leads for ${targetCaller.fullName}`,
            status: "ACTIVE",
            allottedDate: todayStart,
            assignedToId: targetCaller.id,
            createdById: user.id,
          },
          select: { id: true, name: true },
        });
      }

      const existingSheetItem = await tx.callSheetItem.findUnique({
        where: {
          callSheetId_projectLeadId: {
            callSheetId: sheet.id,
            projectLeadId: targetLeadId,
          },
        },
        select: { id: true, notes: true },
      });

      if (existingSheetItem) {
        await tx.callSheetItem.update({
          where: { id: existingSheetItem.id },
          data: {
            status: "PENDING",
            completedAt: null,
            notes: trimmedNote ? `Transferred: ${trimmedNote}` : existingSheetItem.notes,
          },
        });
      } else {
        const maxOrder = await tx.callSheetItem.aggregate({
          where: { callSheetId: sheet.id },
          _max: { sortOrder: true },
        });
        await tx.callSheetItem.create({
          data: {
            callSheetId: sheet.id,
            projectLeadId: targetLeadId,
            sortOrder: (maxOrder._max.sortOrder ?? -1) + 1,
            status: "PENDING",
            notes: trimmedNote ? `Transferred: ${trimmedNote}` : null,
          },
        });
      }

      todaySheet = sheet;
    }

    await tx.callLog.create({
      data: {
        projectLeadId: sourceLead.id,
        userId: user.id,
        direction: "OUTBOUND",
        provider: "MANUAL",
        outcome: "TRANSFERRED",
        notes: transferNote,
        calledAt: now,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId,
        userId: user.id,
        entityType: "project_lead",
        entityId: targetLeadId,
        action: "TRANSFER_LEAD",
        metadata: JSON.stringify({
          sourceLeadId: sourceLead.id,
          targetLeadId,
          fromProjectId: sourceLead.projectId,
          toProjectId: targetProject.id,
          fromCallerId: oldCallerId,
          toCallerId: targetCaller.id,
          note: trimmedNote,
          sourceCallSheetItemId: sourceCallSheetItemId ?? null,
          todaySheetId: todaySheet?.id ?? null,
        }),
      },
    });

    return { targetLeadId, todaySheet };
  });

  await notifyUsers({
    tenantId,
    userIds: [targetCaller.id],
    excludeUserIds: [user.id],
    type: "lead-assign",
    title: `Lead transferred · ${sourceLead.contact.fullName}`,
    body: `${targetProject.name} · transferred by ${user.fullName}${trimmedNote ? ` — ${trimmedNote}` : ""}`,
    href: result.todaySheet
      ? `/call-sheets/${result.todaySheet.id}`
      : `/leads/${result.targetLeadId}`,
  });

  return NextResponse.json({
    ok: true,
    leadId: result.targetLeadId,
    sourceLeadId: sourceLead.id,
    sameProject,
    targetProject,
    targetCaller: { id: targetCaller.id, fullName: targetCaller.fullName },
    sheet: result.todaySheet,
  });
}
