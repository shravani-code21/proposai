import { NextResponse } from "next/server";
import { forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerRole } from "@/lib/rbac";

/** Mark inbound WhatsApp messages in a conversation as read by the agent. */
export async function POST(
  request: Request,
  context: { params: Promise<{ leadId: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();

  const { leadId } = await context.params;
  const lead = await prisma.projectLead.findFirst({
    where: { id: leadId, tenantId: authz.user.tenantId },
    select: { id: true, assignedToId: true },
  });
  if (!lead) return notFound("Conversation not found");
  if (!isManagerRole(authz.user.role) && lead.assignedToId !== authz.user.id) {
    return forbidden();
  }

  const updated = await prisma.whatsAppMessage.updateMany({
    where: {
      tenantId: authz.user.tenantId,
      projectLeadId: leadId,
      direction: "INBOUND",
      readByAgentAt: null,
    },
    data: { readByAgentAt: new Date() },
  });

  return NextResponse.json({ ok: true, markedRead: updated.count });
}
