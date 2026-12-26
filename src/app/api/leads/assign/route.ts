import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { notifyUsers } from "@/lib/integrations/notify";

const schema = z.object({
  leadIds: z.array(z.string().min(1)).min(1).max(500),
  assignedToId: z.string().min(1),
  createCallSheet: z.boolean().optional(),
  callSheetName: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();
  if (!isManagerOpsRole(user.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const { leadIds, assignedToId, createCallSheet, callSheetName } = parsed.data;

  const assignee = await prisma.user.findFirst({
    where: {
      id: assignedToId,
      tenantId: user.tenantId,
      role: { in: ["TELECALLER", "SALES_MANAGER", "FIELD_SALES"] },
      isActive: true,
    },
  });
  if (!assignee) return notFound("Assignee not found");

  const leads = await prisma.projectLead.findMany({
    where: {
      tenantId: user.tenantId,
      id: { in: leadIds },
    },
    select: { id: true, projectId: true },
  });
  if (leads.length === 0) return notFound("No leads found");

  await prisma.projectLead.updateMany({
    where: { id: { in: leads.map((l) => l.id) }, tenantId: user.tenantId },
    data: { assignedToId },
  });

  let sheet: { id: string; name: string } | null = null;
  let warning: string | null = null;
  if (createCallSheet) {
    const projectId = leads[0].projectId;
    const sameProject = leads.every((l) => l.projectId === projectId);
    if (!sameProject) {
      warning = "Leads assigned, but call sheet skipped — select one project at a time.";
    } else {
      const name =
        callSheetName?.trim() ||
        `Assigned · ${assignee.fullName} · ${new Date().toLocaleDateString("en-IN")}`;
      sheet = await prisma.callSheet.create({
        data: {
          tenantId: user.tenantId,
          projectId,
          name,
          description: `Bulk assigned by ${user.email}`,
          assignedToId,
          createdById: user.id,
          status: "ACTIVE",
          items: {
            create: leads.map((lead, index) => ({
              projectLeadId: lead.id,
              sortOrder: index,
              status: "PENDING",
            })),
          },
        },
        select: { id: true, name: true },
      });
    }
  }

  await notifyUsers({
    tenantId: user.tenantId,
    userIds: [assignedToId],
    excludeUserIds: [user.id],
    type: "lead-assign",
    title: `${leads.length} lead${leads.length === 1 ? "" : "s"} assigned`,
    body: `Assigned by ${user.fullName || user.email}`,
    href: sheet ? `/call-sheets/${sheet.id}` : leads.length === 1 ? `/leads/${leads[0].id}` : "/leads",
  });

  await prisma.auditLog.create({
    data: {
      tenantId: user.tenantId,
      userId: user.id,
      entityType: "project_lead",
      entityId: assignedToId,
      action: "BULK_ASSIGN",
      metadata: JSON.stringify({
        count: leads.length,
        assignee: assignee.fullName,
        callSheetId: sheet?.id ?? null,
      }),
    },
  });

  return NextResponse.json({
    ok: true,
    assigned: leads.length,
    assignee: { id: assignee.id, fullName: assignee.fullName },
    sheet,
    warning,
  });
}
