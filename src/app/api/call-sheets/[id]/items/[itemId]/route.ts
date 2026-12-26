import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { getDisposition } from "@/lib/dispositions";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { canAccessAdmin, canUpdateLead, MANAGER_ROLES } from "@/lib/rbac";
import { notifyRoles } from "@/lib/integrations/notify";
import { HOT_SCORE } from "@/lib/routing";
import { analyzeCallHeuristic, scoreLeadHeuristic } from "@/lib/integrations/ai-score";
import { audit } from "@/lib/workflow";

const schema = z.object({
  action: z.enum(["SKIP", "EDIT"]).optional(),
  status: z.enum(["PENDING", "OPEN", "DONE", "SKIPPED"]).optional(),
  disposition: z.string().nullable().optional(),
  notes: z.string().optional().nullable(),
  nextFollowUpAt: z.union([z.string().datetime(), z.literal("none")]).optional().nullable(),
  stage: z.string().min(1).optional(),
  intentTag: z.string().optional().nullable(),
  preferredUnit: z.string().optional().nullable(),
  budgetMax: z.number().int().nonnegative().optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const session = { user: authz.user };
  if (!session.user.tenantId) return forbidden();
  if (!canUpdateLead(session.user.role)) return forbidden();

  const { id, itemId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const sheet = await prisma.callSheet.findFirst({
    where: { id, tenantId: session.user.tenantId },
  });
  if (!sheet) return notFound("Call sheet not found");

  if (
    session.user.role === "TELECALLER" &&
    sheet.assignedToId &&
    sheet.assignedToId !== session.user.id
  ) {
    return forbidden("Not your call sheet");
  }

  const item = await prisma.callSheetItem.findFirst({
    where: { id: itemId, callSheetId: id },
    include: { projectLead: true },
  });
  if (!item) return notFound("Item not found");

  if (parsed.data.action === "EDIT") {
    if (!canAccessAdmin(session.user.role) && !isManagerOpsRole(session.user.role)) {
      return forbidden("Only managers can directly edit call sheet rows");
    }

    const dispObj =
      parsed.data.disposition !== undefined && parsed.data.disposition !== null && parsed.data.disposition !== ""
        ? getDisposition(parsed.data.disposition)
        : undefined;
    if (
      parsed.data.disposition !== undefined &&
      parsed.data.disposition !== null &&
      parsed.data.disposition !== "" &&
      !dispObj
    ) {
      return badRequest("Unknown disposition");
    }

    const nextStatus = parsed.data.status ?? item.status;
    const isClosedStatus = nextStatus === "DONE" || nextStatus === "SKIPPED";
    const resolvedNextFollowUp =
      parsed.data.nextFollowUpAt === undefined
        ? undefined
        : parsed.data.nextFollowUpAt === null || parsed.data.nextFollowUpAt === "none"
          ? null
          : new Date(parsed.data.nextFollowUpAt);

    const nextNotes =
      parsed.data.notes === undefined
        ? undefined
        : parsed.data.notes?.trim() || null;

    const nextDisposition =
      parsed.data.disposition === undefined
        ? undefined
        : parsed.data.disposition || null;

    const scored = scoreLeadHeuristic({
      source: item.projectLead.source,
      budgetMax:
        parsed.data.budgetMax !== undefined ? parsed.data.budgetMax : item.projectLead.budgetMax,
      preferredUnit:
        parsed.data.preferredUnit !== undefined
          ? parsed.data.preferredUnit
          : item.projectLead.preferredUnit,
      notes: nextNotes !== undefined ? nextNotes : item.projectLead.notes,
      attemptCount: item.projectLead.attemptCount,
      lastDisposition:
        nextDisposition !== undefined ? nextDisposition : item.projectLead.lastDisposition,
      intentTag:
        parsed.data.intentTag !== undefined ? parsed.data.intentTag : item.projectLead.intentTag,
      stage: parsed.data.stage ?? dispObj?.stageHint ?? item.projectLead.stage,
    });

    const [updatedItem, updatedLead] = await prisma.$transaction([
      prisma.callSheetItem.update({
        where: { id: itemId },
        data: {
          ...(parsed.data.status !== undefined ? { status: nextStatus } : {}),
          ...(nextDisposition !== undefined ? { disposition: nextDisposition } : {}),
          ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
          ...(parsed.data.status !== undefined
            ? { completedAt: isClosedStatus ? item.completedAt ?? new Date() : null }
            : {}),
        },
      }),
      prisma.projectLead.update({
        where: { id: item.projectLeadId },
        data: {
          ...(parsed.data.stage !== undefined ? { stage: parsed.data.stage } : {}),
          ...(parsed.data.intentTag !== undefined
            ? { intentTag: parsed.data.intentTag?.trim() || null }
            : {}),
          ...(parsed.data.preferredUnit !== undefined
            ? { preferredUnit: parsed.data.preferredUnit?.trim() || null }
            : {}),
          ...(parsed.data.budgetMax !== undefined ? { budgetMax: parsed.data.budgetMax } : {}),
          ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
          ...(nextDisposition !== undefined ? { lastDisposition: nextDisposition } : {}),
          ...(dispObj ? { callStatus: dispObj.callStatus } : {}),
          ...(resolvedNextFollowUp !== undefined ? { nextFollowUpAt: resolvedNextFollowUp } : {}),
          aiScore: scored.score,
          aiScoreReason: scored.reason,
        },
      }),
    ]);

    await audit(session.user, "call_sheet_item", itemId, "MANAGER_EDIT", {
      callSheetId: id,
      projectLeadId: item.projectLeadId,
      status: updatedItem.status,
      disposition: updatedItem.disposition,
      stage: updatedLead.stage,
    });

    const openRemaining = await prisma.callSheetItem.count({
      where: { callSheetId: id, status: { in: ["PENDING", "OPEN"] } },
    });
    if (openRemaining === 0 && sheet.status !== "COMPLETED") {
      await prisma.callSheet.update({
        where: { id },
        data: { status: "COMPLETED" },
      });
    } else if (openRemaining > 0 && sheet.status === "COMPLETED") {
      await prisma.callSheet.update({
        where: { id },
        data: { status: "ACTIVE" },
      });
    }

    return NextResponse.json({
      ok: true,
      item: updatedItem,
      lead: updatedLead,
      aiScore: scored.score,
    });
  }

  if (parsed.data.action === "SKIP") {
    const updatedItem = await prisma.callSheetItem.update({
      where: { id: itemId },
      data: {
        status: "SKIPPED",
        completedAt: new Date(),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes || null } : {}),
      },
    });

    await audit(session.user, "call_sheet_item", itemId, "SKIP", {
      callSheetId: id,
      projectLeadId: item.projectLeadId,
    });

    const openRemaining = await prisma.callSheetItem.count({
      where: { callSheetId: id, status: { in: ["PENDING", "OPEN"] } },
    });
    if (openRemaining === 0 && sheet.status !== "COMPLETED") {
      await prisma.callSheet.update({
        where: { id },
        data: { status: "COMPLETED" },
      });
    }

    return NextResponse.json({ ok: true, item: updatedItem, skipped: true });
  }

  if (!parsed.data.disposition) return badRequest("Disposition is required");
  const disposition = getDisposition(parsed.data.disposition);
  if (!disposition) return badRequest("Unknown disposition");

  if (
    disposition.keepOpen &&
    (parsed.data.nextFollowUpAt === null || parsed.data.nextFollowUpAt === "none")
  ) {
    return badRequest("Next follow-up is required when keeping a lead open");
  }

  const nextFollowUpAt =
    parsed.data.nextFollowUpAt && parsed.data.nextFollowUpAt !== "none"
      ? new Date(parsed.data.nextFollowUpAt)
      : disposition.keepOpen
        ? new Date(Date.now() + 2 * 60 * 60 * 1000)
        : null;

  const itemStatus = disposition.keepOpen ? "OPEN" : "DONE";

  const scored = scoreLeadHeuristic({
    source: item.projectLead.source,
    budgetMax: item.projectLead.budgetMax,
    preferredUnit: item.projectLead.preferredUnit,
    notes: parsed.data.notes || item.projectLead.notes,
    attemptCount: item.projectLead.attemptCount + 1,
    lastDisposition: disposition.value,
    intentTag:
      "intentTag" in disposition && disposition.intentTag
        ? disposition.intentTag
        : item.projectLead.intentTag,
    stage: disposition.stageHint || item.projectLead.stage,
  });

  const [updatedItem, , callLog] = await prisma.$transaction([
    prisma.callSheetItem.update({
      where: { id: itemId },
      data: {
        disposition: disposition.value,
        notes: parsed.data.notes || null,
        status: itemStatus,
        attemptedAt: new Date(),
        completedAt: disposition.keepOpen ? null : new Date(),
      },
    }),
    prisma.projectLead.update({
      where: { id: item.projectLeadId },
      data: {
        lastDisposition: disposition.value,
        callStatus: disposition.callStatus,
        notes: parsed.data.notes
          ? [item.projectLead.notes, parsed.data.notes].filter(Boolean).join("\n")
          : undefined,
        attemptCount: { increment: 1 },
        lastContactAt: new Date(),
        nextFollowUpAt,
        aiScore: scored.score,
        aiScoreReason: scored.reason,
        ...("intentTag" in disposition && disposition.intentTag
          ? { intentTag: disposition.intentTag }
          : {}),
        ...(disposition.stageHint ? { stage: disposition.stageHint } : {}),
        ...(sheet.assignedToId || session.user.role === "TELECALLER"
          ? { assignedToId: sheet.assignedToId ?? session.user.id }
          : {}),
      },
    }),
    prisma.callLog.create({
      data: {
        projectLeadId: item.projectLeadId,
        userId: session.user.id,
        direction: "OUTBOUND",
        provider: "MANUAL",
        outcome: disposition.value,
        notes: parsed.data.notes || null,
        durationSec: disposition.keepOpen ? 0 : null,
        calledAt: new Date(),
      },
    }),
  ]);

  const analysis = analyzeCallHeuristic({
    disposition: disposition.value,
    notes: parsed.data.notes,
    durationSec: callLog.durationSec,
  });
  await prisma.callAiAnalysis.create({
    data: { callLogId: callLog.id, ...analysis },
  });

  await audit(session.user, "call_sheet_item", itemId, "DISPOSITION", {
    callSheetId: id,
    projectLeadId: item.projectLeadId,
    disposition: disposition.value,
    nextFollowUpAt,
  });

  const openRemaining = await prisma.callSheetItem.count({
    where: { callSheetId: id, status: { in: ["PENDING", "OPEN"] } },
  });
  if (openRemaining === 0 && sheet.status !== "COMPLETED") {
    await prisma.callSheet.update({
      where: { id },
      data: { status: "COMPLETED" },
    });
  } else if (itemStatus === "OPEN" && sheet.status === "COMPLETED") {
    await prisma.callSheet.update({
      where: { id },
      data: { status: "ACTIVE" },
    });
  }

  const becameHot =
    (scored.score >= HOT_SCORE && (item.projectLead.aiScore ?? 0) < HOT_SCORE) ||
    ("intentTag" in disposition &&
      disposition.intentTag === "POSSIBLE_BUYER" &&
      item.projectLead.intentTag !== "POSSIBLE_BUYER");
  if (becameHot) {
    const contact = await prisma.contact.findUnique({
      where: { id: item.projectLead.contactId },
      select: { fullName: true },
    });
    await notifyRoles({
      tenantId: session.user.tenantId,
      roles: MANAGER_ROLES,
      type: "lead-hot",
      title: `Hot lead · score ${scored.score}`,
      body: `${contact?.fullName ?? "Lead"} · ${disposition.label} by ${session.user.fullName}`,
      href: `/leads/${item.projectLeadId}`,
      dedupeKey: `hot:${item.projectLeadId}`,
      excludeUserIds: [session.user.id],
    });
  }

  return NextResponse.json({
    ok: true,
    item: updatedItem,
    disposition,
    aiScore: scored.score,
    analysis,
  });
}
