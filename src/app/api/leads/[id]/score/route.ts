import { NextResponse } from "next/server";
import { forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { scoreLeadHeuristic } from "@/lib/integrations/ai-score";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { canUpdateLead } from "@/lib/rbac";
import { audit, findLeadForUser } from "@/lib/workflow";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canUpdateLead(authz.user.role)) return forbidden();

  const { id } = await ctx.params;
  const lead = await findLeadForUser(authz.user, id);
  if (!lead) return notFound();

  const scored = scoreLeadHeuristic({
    source: lead.source,
    budgetMax: lead.budgetMax,
    preferredUnit: lead.preferredUnit,
    notes: lead.notes,
    attemptCount: lead.attemptCount,
    lastDisposition: lead.lastDisposition,
    intentTag: lead.intentTag,
    stage: lead.stage,
  });

  const updated = await prisma.projectLead.update({
    where: { id: lead.id },
    data: { aiScore: scored.score, aiScoreReason: scored.reason },
  });

  await upsertIntegrationStatus({
    tenantId: authz.user.tenantId,
    provider: "AI",
    status: "CONNECTED",
    touched: true,
  });

  await audit(authz.user, "project_lead", lead.id, "RESCORE", {
    aiScore: updated.aiScore,
    previousScore: lead.aiScore,
  });

  return NextResponse.json({
    aiScore: updated.aiScore,
    aiScoreReason: updated.aiScoreReason,
    provider: scored.provider,
  });
}
