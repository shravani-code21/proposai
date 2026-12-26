import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { isManagerOpsRole } from "@/lib/lead-scope";

const resolveSchema = z.object({
  contactId: z.string().min(1),
  keepUserId: z.string().min(1),
  keepLeadId: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!isManagerOpsRole(authz.user.role)) return forbidden();

  const tenantId = authz.user.tenantId;
  const parsed = resolveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("contactId and keepUserId are required");

  const { contactId, keepUserId, keepLeadId } = parsed.data;

  const [contact, keepUser] = await Promise.all([
    prisma.contact.findFirst({
      where: { id: contactId, tenantId },
      select: { id: true, fullName: true, phone: true },
    }),
    prisma.user.findFirst({
      where: { id: keepUserId, tenantId, isActive: true },
      select: { id: true, fullName: true },
    }),
  ]);

  if (!contact) return notFound("Contact not found");
  if (!keepUser) return notFound("Target caller not found");

  if (keepLeadId) {
    const keepLead = await prisma.projectLead.findFirst({
      where: { id: keepLeadId, tenantId, contactId },
      select: { id: true },
    });
    if (!keepLead) return notFound("Lead not found for this contact");
  }

  const now = new Date();
  const resolutionNote = `Duplicate resolved — kept with ${keepUser.fullName}`;

  const result = await prisma.$transaction(async (tx) => {
    const activeItems = await tx.callSheetItem.findMany({
      where: {
        status: { in: ["PENDING", "OPEN"] },
        projectLead: { contactId, tenantId },
        callSheet: { tenantId },
      },
      select: {
        id: true,
        callSheet: { select: { assignedToId: true } },
      },
    });

    const itemIdsToSkip = activeItems
      .filter((item) => item.callSheet.assignedToId !== keepUserId)
      .map((item) => item.id);

    if (itemIdsToSkip.length > 0) {
      await tx.callSheetItem.updateMany({
        where: { id: { in: itemIdsToSkip } },
        data: {
          status: "SKIPPED",
          notes: resolutionNote,
          completedAt: now,
        },
      });
    }

    const activeLeads = await tx.projectLead.findMany({
      where: {
        tenantId,
        contactId,
        callStatus: { in: ["OPEN", "IN_PROGRESS"] },
      },
      orderBy: [{ updatedAt: "desc" }],
      select: { id: true, projectId: true, assignedToId: true },
    });

    const primaryByProject = new Map<string, string>();
    const updatedLeadIds: string[] = [];
    const parkedLeadIds: string[] = [];

    if (keepLeadId) {
      const keepLead = await tx.projectLead.findFirst({
        where: { id: keepLeadId, tenantId, contactId },
        select: { id: true, projectId: true },
      });
      if (keepLead) {
        primaryByProject.set(keepLead.projectId, keepLead.id);
        await tx.projectLead.update({
          where: { id: keepLead.id },
          data: { assignedToId: keepUserId, assignedAt: now },
        });
        updatedLeadIds.push(keepLead.id);
      }
    }

    for (const lead of activeLeads) {
      if (primaryByProject.get(lead.projectId) === lead.id) continue;

      if (!primaryByProject.has(lead.projectId)) {
        const preferred =
          activeLeads.find(
            (l) => l.projectId === lead.projectId && l.assignedToId === keepUserId,
          ) ?? lead;
        primaryByProject.set(lead.projectId, preferred.id);
        await tx.projectLead.update({
          where: { id: preferred.id },
          data: { assignedToId: keepUserId, assignedAt: now },
        });
        updatedLeadIds.push(preferred.id);

        if (lead.id !== preferred.id) {
          await tx.projectLead.update({
            where: { id: lead.id },
            data: { callStatus: "PARKED", notes: resolutionNote },
          });
          parkedLeadIds.push(lead.id);
        }
      } else {
        await tx.projectLead.update({
          where: { id: lead.id },
          data: { callStatus: "PARKED", notes: resolutionNote },
        });
        parkedLeadIds.push(lead.id);
      }
    }

    return {
      skippedItems: itemIdsToSkip.length,
      updatedLeadIds,
      parkedLeadIds,
      primaryLeadId: updatedLeadIds[0] ?? keepLeadId ?? null,
    };
  });

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: authz.user.id,
      entityType: "contact",
      entityId: contact.id,
      action: "RESOLVE_DUPLICATE",
      metadata: JSON.stringify({
        contactId: contact.id,
        keepUserId,
        keepUserName: keepUser.fullName,
        keepLeadId: keepLeadId ?? null,
        skippedItems: result.skippedItems,
        updatedLeads: result.updatedLeadIds.length,
        parkedLeads: result.parkedLeadIds.length,
      }),
    },
  });

  await notifyUsers({
    tenantId,
    userIds: [keepUserId],
    excludeUserIds: [authz.user.id],
    type: "lead-assign",
    title: "Duplicate lead resolved",
    body: `${contact.fullName} (${contact.phone}) assigned exclusively to you.`,
    href: result.primaryLeadId ? `/leads/${result.primaryLeadId}` : "/leads",
  });

  return NextResponse.json({
    ok: true,
    contactId: contact.id,
    keepUserId,
    skippedItems: result.skippedItems,
    updatedLeads: result.updatedLeadIds.length,
    parkedLeads: result.parkedLeadIds.length,
  });
}
