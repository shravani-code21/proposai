import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { exotelClickToCall } from "@/lib/integrations/exotel";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { exotelConfigured, webhookPublicBase } from "@/lib/integrations/env";
import { canUpdateLead, canViewUnmaskedPhone } from "@/lib/rbac";
import { audit, findLeadForUser } from "@/lib/workflow";

const schema = z.object({
  projectLeadId: z.string().min(1),
  agentPhone: z.string().min(8).optional(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canUpdateLead(authz.user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("projectLeadId required");

  const lead = await findLeadForUser(authz.user, parsed.data.projectLeadId);
  if (!lead) return notFound("Lead not found");

  const agent =
    parsed.data.agentPhone ||
    (
      await prisma.user.findUnique({
        where: { id: authz.user.id },
        select: { phone: true },
      })
    )?.phone;

  if (!exotelConfigured()) {
    if (!canViewUnmaskedPhone(authz.user.role) && authz.user.role !== "TELECALLER") {
      return badRequest("Exotel telephony is not configured for masked dialing");
    }
    await audit(authz.user, "project_lead", lead.id, "CLICK_TO_CALL", {
      mode: "tel",
    });
    return NextResponse.json({
      ok: true,
      mode: "tel",
      telUrl: `tel:${lead.contact.phone}`,
      message: "Use device dial pad",
    });
  }

  if (!agent) {
    return badRequest("Set your phone on profile or pass agentPhone for Exotel connect");
  }

  const callback = webhookPublicBase()
    ? `${webhookPublicBase()}/api/webhooks/exotel`
    : undefined;

  const result = await exotelClickToCall({
    agentPhone: agent,
    customerPhone: lead.contact.phone,
    statusCallbackUrl: callback,
  });

  if (!result.ok) {
    await upsertIntegrationStatus({
      tenantId: authz.user.tenantId,
      provider: "EXOTEL",
      status: "ERROR",
      lastError: result.error,
    });
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  await prisma.callLog.create({
    data: {
      projectLeadId: lead.id,
      userId: authz.user.id,
      direction: "OUTBOUND",
      provider: "EXOTEL",
      externalId: result.callSid || null,
      outcome: "INITIATED",
      notes: "Exotel click-to-call",
    },
  });

  await upsertIntegrationStatus({
    tenantId: authz.user.tenantId,
    provider: "EXOTEL",
    status: "CONNECTED",
    touched: true,
  });

  return NextResponse.json({
    ok: true,
    mode: "exotel",
    callSid: result.callSid,
  });
}
