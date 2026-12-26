import { format } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { messageCustomer } from "@/lib/customer-messages";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { canUpdateLead } from "@/lib/rbac";
import { pickLeastLoaded } from "@/lib/routing";
import { advancedStage, audit, findLeadForUser } from "@/lib/workflow";

const VISIT_ROLES = ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER", "FIELD_SALES"];

const schema = z.object({
  projectLeadId: z.string().min(1),
  scheduledAt: z.string().datetime({ offset: true }),
  userId: z.string().min(1).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId || !canUpdateLead(user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const scheduledAt = new Date(parsed.data.scheduledAt);
  if (scheduledAt.getTime() < Date.now() - 5 * 60_000) {
    return badRequest("Pick a time in the future");
  }

  const lead = await findLeadForUser(user, parsed.data.projectLeadId);
  if (!lead) return notFound("Lead not found");

  const open = await prisma.siteVisit.findFirst({
    where: { projectLeadId: lead.id, status: { in: ["SCHEDULED", "RESCHEDULED"] } },
  });
  if (open) {
    return NextResponse.json(
      { error: "This lead already has an upcoming visit. Reschedule it instead." },
      { status: 409 },
    );
  }

  let executiveId = parsed.data.userId ?? null;
  if (executiveId) {
    const exec = await prisma.user.findFirst({
      where: { id: executiveId, tenantId: user.tenantId, isActive: true, role: { in: VISIT_ROLES } },
    });
    if (!exec) return badRequest("Pick an active field or sales user");
  } else if (VISIT_ROLES.includes(user.role)) {
    executiveId = user.id;
  } else {
    executiveId = (await pickLeastLoaded(user.tenantId, "FIELD"))?.id ?? user.id;
  }

  const visit = await prisma.siteVisit.create({
    data: {
      projectLeadId: lead.id,
      projectId: lead.projectId,
      userId: executiveId,
      scheduledAt,
      status: "SCHEDULED",
      feedback: parsed.data.note?.trim() || null,
    },
  });

  await prisma.projectLead.update({
    where: { id: lead.id },
    data: { stage: advancedStage(lead.stage, "SITE_VISIT"), lastContactAt: new Date() },
  });

  await audit(user, "site_visit", visit.id, "SCHEDULE", {
    projectLeadId: lead.id,
    scheduledAt: scheduledAt.toISOString(),
    executiveId,
  });

  const when = format(scheduledAt, "EEE d MMM, h:mm a");
  await notifyUsers({
    tenantId: user.tenantId,
    userIds: [executiveId, lead.assignedToId],
    excludeUserIds: [user.id],
    type: "visit-updates",
    title: `Site visit booked · ${when}`,
    body: `${lead.contact.fullName} · ${lead.project.name} · by ${user.fullName}`,
    href: `/leads/${lead.id}`,
  });

  await messageCustomer({
    tenantId: user.tenantId,
    phone: lead.contact.phone,
    template: "propos_visit_scheduled",
    params: [lead.contact.fullName, lead.project.name, when],
    entityType: "site_visit",
    entityId: visit.id,
    action: "CUSTOMER_SCHEDULED",
  });

  return NextResponse.json({ ok: true, visit });
}
