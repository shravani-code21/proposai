import { format } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { messageCustomer } from "@/lib/customer-messages";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { canUpdateLead } from "@/lib/rbac";
import { advancedStage, audit, canActOnOwnedRecord } from "@/lib/workflow";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reschedule"),
    scheduledAt: z.string().datetime({ offset: true }),
    note: z.string().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal("complete"),
    feedback: z.string().min(2).max(2000),
    nextFollowUpAt: z.string().datetime({ offset: true }).optional().nullable(),
  }),
  z.object({ action: z.literal("no_show"), note: z.string().max(500).optional().nullable() }),
  z.object({ action: z.literal("cancel"), note: z.string().max(500).optional().nullable() }),
]);

const OPEN = ["SCHEDULED", "RESCHEDULED"];

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId || !canUpdateLead(user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const input = parsed.data;

  const { id } = await ctx.params;
  const visit = await prisma.siteVisit.findFirst({
    where: { id, projectLead: { tenantId: user.tenantId } },
    include: {
      project: { select: { name: true } },
      projectLead: { include: { contact: true } },
    },
  });
  if (!visit) return notFound("Visit not found");
  if (!canActOnOwnedRecord(user, [visit.userId, visit.projectLead.assignedToId])) {
    return forbidden("Only the visit owner or a manager can change this visit");
  }
  if (!OPEN.includes(visit.status)) {
    return badRequest(`Visit is already ${visit.status.toLowerCase().replace(/_/g, " ")}`);
  }

  const lead = visit.projectLead;
  const name = lead.contact.fullName;
  const now = new Date();
  let title = "";
  let body = "";
  let customer: { template: string; params: string[]; action: string } | null = null;

  if (input.action === "reschedule") {
    const at = new Date(input.scheduledAt);
    if (at.getTime() < Date.now() - 5 * 60_000) return badRequest("Pick a time in the future");
    const when = format(at, "EEE d MMM, h:mm a");
    await prisma.siteVisit.update({
      where: { id },
      data: {
        scheduledAt: at,
        status: "RESCHEDULED",
        ...(input.note?.trim() ? { feedback: input.note.trim() } : {}),
      },
    });
    title = `Visit moved to ${when}`;
    body = `${name} · ${visit.project.name}`;
    customer = {
      template: "propos_visit_rescheduled",
      params: [name, visit.project.name, when],
      action: `CUSTOMER_RESCHEDULED_${at.getTime()}`,
    };
  } else if (input.action === "complete") {
    const followUp = input.nextFollowUpAt
      ? new Date(input.nextFollowUpAt)
      : new Date(now.getTime() + 24 * 60 * 60_000);
    await prisma.$transaction([
      prisma.siteVisit.update({
        where: { id },
        data: { status: "COMPLETED", completedAt: now, feedback: input.feedback.trim() },
      }),
      prisma.projectLead.update({
        where: { id: lead.id },
        data: {
          stage: advancedStage(lead.stage, "SITE_VISIT"),
          lastContactAt: now,
          nextFollowUpAt: followUp,
          callStatus: lead.callStatus === "DONE" ? "IN_PROGRESS" : lead.callStatus,
          notes: [lead.notes, `Site visit ${format(now, "d MMM")}: ${input.feedback.trim()}`]
            .filter(Boolean)
            .join("\n"),
        },
      }),
    ]);
    title = `Visit done · ${name}`;
    body = `${input.feedback.trim().slice(0, 140)} · follow up ${format(followUp, "d MMM, h:mm a")}`;
  } else if (input.action === "no_show") {
    await prisma.$transaction([
      prisma.siteVisit.update({
        where: { id },
        data: { status: "NO_SHOW", feedback: input.note?.trim() || visit.feedback },
      }),
      prisma.projectLead.update({
        where: { id: lead.id },
        data: { nextFollowUpAt: new Date(now.getTime() + 2 * 60 * 60_000) },
      }),
    ]);
    title = `No-show · ${name}`;
    body = `${visit.project.name}. Call within 2 hours to rebook.`;
  } else {
    await prisma.siteVisit.update({
      where: { id },
      data: { status: "CANCELLED", feedback: input.note?.trim() || visit.feedback },
    });
    title = `Visit cancelled · ${name}`;
    body = `${visit.project.name}${input.note ? ` · ${input.note}` : ""}`;
    customer = {
      template: "propos_visit_cancelled",
      params: [name, visit.project.name],
      action: "CUSTOMER_CANCELLED",
    };
  }

  await audit(user, "site_visit", id, input.action.toUpperCase(), input);

  await notifyUsers({
    tenantId: user.tenantId,
    userIds: [visit.userId, lead.assignedToId],
    excludeUserIds: [user.id],
    type: "visit-updates",
    title,
    body: `${body} · by ${user.fullName}`,
    href: `/leads/${lead.id}`,
  });

  if (customer) {
    await messageCustomer({
      tenantId: user.tenantId,
      phone: lead.contact.phone,
      entityType: "site_visit",
      entityId: id,
      ...customer,
    });
  }

  return NextResponse.json({ ok: true });
}
