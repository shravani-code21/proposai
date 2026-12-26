import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { webhookPublicBase } from "@/lib/integrations/env";
import { startVapiOutboundCall } from "@/lib/integrations/vapi";
import { getProjectBriefData } from "@/lib/project-brief";
import { canUpdateLead, canViewUnmaskedPhone } from "@/lib/rbac";
import { audit, findLeadForUser } from "@/lib/workflow";

const schema = z.object({
  projectLeadId: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
  phone: z.string().min(8).optional(),
  name: z.string().min(1).max(120).optional(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canUpdateLead(authz.user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid payload");

  const { projectLeadId, projectId, phone, name } = parsed.data;

  let targetPhone = "";
  let targetName = name?.trim() || "Buyer";
  let targetProjectId = projectId || "";
  let resolvedLeadId: string | null = null;

  if (projectLeadId) {
    const lead = await findLeadForUser(authz.user, projectLeadId);
    if (!lead) return notFound("Lead not found");
    targetPhone = lead.contact.phone;
    targetName = lead.contact.fullName;
    targetProjectId = lead.projectId;
    resolvedLeadId = lead.id;
  } else if (phone && projectId) {
    if (!canViewUnmaskedPhone(authz.user.role)) {
      return forbidden("Custom number dialing requires manager or sales permissions");
    }
    targetPhone = phone;
  } else {
    return badRequest("Provide projectLeadId or (phone and projectId)");
  }

  const projectBrief = await getProjectBriefData(authz.user.tenantId, targetProjectId);
  if (!projectBrief) return notFound("Project not found");

  const webhookUrl = webhookPublicBase()
    ? `${webhookPublicBase()}/api/webhooks/vapi`
    : undefined;

  const result = await startVapiOutboundCall({
    customerPhone: targetPhone,
    customerName: targetName,
    project: projectBrief,
    webhookUrl,
  });

  if (!result.ok) {
    await upsertIntegrationStatus({
      tenantId: authz.user.tenantId,
      provider: "AI",
      status: "ERROR",
      lastError: result.error,
    });
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  if (resolvedLeadId) {
    await prisma.callLog.create({
      data: {
        projectLeadId: resolvedLeadId,
        userId: authz.user.id,
        direction: "OUTBOUND",
        provider: "VAPI_AI",
        externalId: result.callId || null,
        outcome: "INITIATED",
        notes: "Autonomous Vapi AI call initiated",
      },
    });
  }

  await upsertIntegrationStatus({
    tenantId: authz.user.tenantId,
    provider: "AI",
    status: "CONNECTED",
    touched: true,
  });

  await audit(authz.user, "ai_voice_call", resolvedLeadId ?? targetProjectId, "START_VAPI_CALL", {
    callId: result.callId,
    status: result.status,
  });

  return NextResponse.json({
    ok: true,
    callId: result.callId,
    status: result.status,
  });
}
