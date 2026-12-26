import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { generateAiVoiceTurn } from "@/lib/ai-voice-agent";
import { prisma } from "@/lib/db";
import { getDisposition } from "@/lib/dispositions";
import { getProjectBriefData } from "@/lib/project-brief";
import { canUpdateLead } from "@/lib/rbac";
import { advancedStage, audit, findLeadForUser, type LEAD_STAGES } from "@/lib/workflow";

const turnSchema = z.object({
  action: z.literal("turn"),
  leadId: z.string().min(1),
  projectId: z.string().min(1).optional(),
  userMessage: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["agent", "buyer"]),
        text: z.string().max(2000),
      }),
    )
    .max(40)
    .optional(),
});

const completeSchema = z.object({
  action: z.literal("complete"),
  leadId: z.string().min(1),
  disposition: z.string().min(1),
  summary: z.string().min(1).max(4000),
  durationSec: z.number().int().min(0).max(36000).optional().nullable(),
  sentiment: z.string().max(40).optional().nullable(),
  intent: z.string().max(80).optional().nullable(),
  nextAction: z.string().max(500).optional().nullable(),
  keyPoints: z.array(z.string().max(200)).max(20).optional(),
  aiScore: z.number().int().min(0).max(100).optional().nullable(),
  intentTag: z.string().max(60).optional().nullable(),
  nextFollowUpAt: z.string().datetime({ offset: true }).optional().nullable(),
});

const requestSchema = z.discriminatedUnion("action", [turnSchema, completeSchema]);

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;

  if (!user.tenantId || !canUpdateLead(user.role)) {
    return forbidden();
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid AI voice assistant payload");
  }

  if (parsed.data.action === "turn") {
    const lead = await findLeadForUser(user, parsed.data.leadId);
    if (!lead) return notFound("Lead not found");

    const targetProjectId = parsed.data.projectId || lead.projectId;
    const project = await getProjectBriefData(user.tenantId, targetProjectId);
    if (!project) return notFound("Project not found");

    const result = await generateAiVoiceTurn({
      project,
      lead: {
        contactName: lead.contact.fullName,
        stage: lead.stage,
        preferredUnit: lead.preferredUnit,
        budgetMax: lead.budgetMax,
        notes: lead.notes,
      },
      history: parsed.data.history ?? [],
      userMessage: parsed.data.userMessage,
    });

    return NextResponse.json({
      reply: result.reply,
      intent: result.intent,
      intentLabel: result.intentLabel,
      bant: result.bant,
      recommendedDisposition: result.recommendedDisposition,
      suggestedFollowUp: result.suggestedFollowUp,
      aiScore: result.aiScore,
      intentTag: result.intentTag,
      sentiment: result.sentiment,
      matchedFaq: result.matchedFaq,
      keyPoints: result.keyPoints,
      provider: result.provider,
    });
  }

  const data = parsed.data;
  const lead = await findLeadForUser(user, data.leadId);
  if (!lead) return notFound("Lead not found");

  const dispMeta = getDisposition(data.disposition);
  if (!dispMeta) {
    return badRequest("Unknown disposition");
  }

  const callLog = await prisma.callLog.create({
    data: {
      projectLeadId: lead.id,
      userId: user.id,
      direction: "OUTBOUND",
      provider: "AI_VOICE",
      outcome: dispMeta.value,
      notes: data.summary.trim(),
      durationSec: data.durationSec ?? null,
    },
  });

  await prisma.callAiAnalysis.create({
    data: {
      callLogId: callLog.id,
      sentiment: data.sentiment ?? "neutral",
      intent: data.intent ?? "GENERAL",
      summary: data.summary.trim(),
      nextBestAction: data.nextAction ?? null,
      objectionTags: data.keyPoints?.length ? data.keyPoints.join(", ") : null,
      qualityScore: data.aiScore ?? null,
    },
  });

  const nextStage = dispMeta.stageHint
    ? advancedStage(lead.stage, dispMeta.stageHint as (typeof LEAD_STAGES)[number])
    : lead.stage;

  const resolvedIntentTag =
    data.intentTag ??
    ("intentTag" in dispMeta ? dispMeta.intentTag : undefined) ??
    lead.intentTag;

  const updatedLead = await prisma.projectLead.update({
    where: { id: lead.id },
    data: {
      lastDisposition: dispMeta.value,
      callStatus: dispMeta.callStatus,
      attemptCount: { increment: 1 },
      lastContactAt: new Date(),
      ...(data.aiScore != null ? { aiScore: data.aiScore } : {}),
      stage: nextStage,
      ...(resolvedIntentTag !== undefined ? { intentTag: resolvedIntentTag } : {}),
      ...(data.nextFollowUpAt !== undefined
        ? { nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null }
        : {}),
    },
  });

  await audit(user, "project_lead", lead.id, "AI_VOICE_CALL", {
    callLogId: callLog.id,
    disposition: dispMeta.value,
    stage: updatedLead.stage,
    aiScore: updatedLead.aiScore,
    intentTag: updatedLead.intentTag,
  });

  return NextResponse.json({
    ok: true,
    callLogId: callLog.id,
    disposition: dispMeta.value,
    stage: updatedLead.stage,
    aiScore: updatedLead.aiScore,
  });
}
