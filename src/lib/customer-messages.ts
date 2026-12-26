import { prisma } from "@/lib/db";
import { sendWhatsAppTemplate } from "@/lib/integrations/whatsapp";

/**
 * WhatsApp a customer (contact) and record it on the audit trail.
 * With `once`, a repeat of the same entity/action is skipped.
 */
export async function messageCustomer(input: {
  tenantId: string;
  phone: string | null | undefined;
  template: string;
  params: string[];
  entityType: string;
  entityId: string;
  action: string;
  once?: boolean;
}) {
  if (!input.phone) return { ok: false as const, error: "no_phone" };
  if (input.once) {
    const prior = await prisma.auditLog.findFirst({
      where: {
        tenantId: input.tenantId,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
      },
      select: { id: true },
    });
    if (prior) return { ok: false as const, error: "already_sent" };
  }

  const result = await sendWhatsAppTemplate({
    toPhone: input.phone,
    template: input.template,
    bodyParams: input.params,
  });
  await prisma.auditLog.create({
    data: {
      tenantId: input.tenantId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      metadata: JSON.stringify({
        channel: "whatsapp",
        template: input.template,
        delivered: result.ok,
        error: result.ok ? null : result.error,
      }),
    },
  });
  return result;
}
