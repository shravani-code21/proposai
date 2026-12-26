import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { findDuplicateActiveCallers, startOfDay } from "@/lib/duplicate-leads";
import { canAccessAdmin, canAccessApp, isSuperAdmin } from "@/lib/rbac";
import { notifyUsers } from "@/lib/integrations/notify";

const ASSIGNEE_ROLES = [
  "TELECALLER",
  "SALES_MANAGER",
  "FIELD_SALES",
  "PROJECT_HEAD",
  "DIRECTOR",
  "SUPER_ADMIN",
] as const;

const createSchema = z.object({
  name: z.string().min(2),
  projectId: z.string().min(1),
  description: z.string().optional().nullable(),
  assignedToId: z.string().optional().nullable(),
  assignedToIds: z.array(z.string()).optional(),
  allottedDate: z.string().optional().nullable(),
  leadIds: z.array(z.string()).optional(),
  includeOpenOnly: z.boolean().optional(),
  includeClosedFallback: z.boolean().optional(),
  source: z.string().optional().nullable(),
  stage: z.string().optional().nullable(),
  possibleBuyersOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessApp(session.user.role)) return forbidden();

  const where =
    session.user.role === "TELECALLER"
      ? {
          tenantId: session.user.tenantId,
          OR: [{ assignedToId: session.user.id }, { assignedToId: null }],
        }
      : { tenantId: session.user.tenantId };

  const sheets = await prisma.callSheet.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: {
      project: true,
      assignedTo: true,
      _count: { select: { items: true } },
    },
  });

  return NextResponse.json({ sheets });
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const session = { user: authz.user };
  if (!session.user.tenantId) return forbidden();
  if (!canAccessAdmin(session.user.role) && !isSuperAdmin(session.user.role)) {
    return forbidden();
  }

  const tenantId = session.user.tenantId;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const {
    name,
    projectId,
    description,
    assignedToId,
    assignedToIds,
    allottedDate: allottedDateRaw,
    leadIds,
    includeOpenOnly,
    includeClosedFallback,
    source,
    stage,
    possibleBuyersOnly,
    limit,
  } = parsed.data;

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const rawCallerIds = assignedToIds?.length
    ? assignedToIds
    : assignedToId
      ? [assignedToId]
      : [];
  const targetCallerIds = [...new Set(rawCallerIds.map((id) => id.trim()).filter(Boolean))];
  const targetCallerSet = new Set(targetCallerIds);
  const allottedDate = startOfDay(allottedDateRaw || undefined);

  let targetCallers: { id: string; fullName: string }[] = [];
  if (targetCallerIds.length > 0) {
    const assignees = await prisma.user.findMany({
      where: {
        id: { in: targetCallerIds },
        tenantId,
        isActive: true,
        role: { in: [...ASSIGNEE_ROLES] },
      },
      select: { id: true, fullName: true },
    });
    const byId = new Map(assignees.map((u) => [u.id, u]));
    if (byId.size !== targetCallerIds.length) {
      return badRequest("Assignee must be an active calling or sales user");
    }
    targetCallers = targetCallerIds.map((id) => byId.get(id)!);
  }

  const filters = {
    tenantId,
    projectId,
    ...(includeOpenOnly !== false ? { callStatus: { in: ["OPEN", "IN_PROGRESS"] } } : {}),
    ...(source ? { source } : {}),
    ...(stage ? { stage } : {}),
    ...(possibleBuyersOnly ? { intentTag: "POSSIBLE_BUYER" } : {}),
  };

  let leads =
    leadIds && leadIds.length > 0
      ? await prisma.projectLead.findMany({
          where: {
            tenantId,
            projectId,
            id: { in: leadIds },
          },
        })
      : await prisma.projectLead.findMany({
          where: filters,
          orderBy: [{ nextFollowUpAt: "asc" }, { updatedAt: "desc" }],
          take:
            targetCallerSet.size > 0
              ? Math.min((limit ?? 100) * 3, 500)
              : (limit ?? 100),
        });

  if (
    leads.length === 0 &&
    includeOpenOnly !== false &&
    includeClosedFallback === true &&
    !leadIds?.length
  ) {
    leads = await prisma.projectLead.findMany({
      where: {
        tenantId,
        projectId,
        ...(source ? { source } : {}),
        ...(stage ? { stage } : {}),
        ...(possibleBuyersOnly ? { intentTag: "POSSIBLE_BUYER" } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: limit ?? 100,
    });
  }

  if (leads.length === 0) {
    return badRequest("No matching leads found for this call sheet");
  }

  const skippedDuplicates: { fullName: string; phone: string; activeWith: string }[] = [];
  let assignableLeads = leads;

  if (targetCallerSet.size > 0) {
    const dupMap = await findDuplicateActiveCallers(
      tenantId,
      [...new Set(leads.map((l) => l.contactId))],
    );
    assignableLeads = [];
    for (const lead of leads) {
      const info = dupMap.get(lead.contactId);
      const conflictingTouches =
        info?.touches.filter((t) => !targetCallerSet.has(t.userId)) ?? [];
      if (conflictingTouches.length > 0 && info) {
        skippedDuplicates.push({
          fullName: info.fullName,
          phone: info.phone,
          activeWith: [...new Set(conflictingTouches.map((t) => t.fullName))].join(", "),
        });
        continue;
      }
      assignableLeads.push(lead);
      if (limit && assignableLeads.length >= limit) break;
    }
  }

  if (assignableLeads.length === 0) {
    return NextResponse.json(
      {
        error: "All matching leads are already active with other callers",
        skippedDuplicates,
      },
      { status: 400 },
    );
  }

  const now = new Date();

  if (targetCallers.length > 1) {
    const chunks: (typeof assignableLeads)[] = targetCallers.map(() => []);
    assignableLeads.forEach((lead, index) => {
      chunks[index % targetCallers.length].push(lead);
    });

    const batchId = randomUUID();
    const sheets: Array<
      Awaited<ReturnType<typeof prisma.callSheet.create>> & {
        _count: { items: number };
        callerName: string;
      }
    > = [];

    for (let i = 0; i < targetCallers.length; i++) {
      const caller = targetCallers[i];
      const chunk = chunks[i];
      if (chunk.length === 0) continue;

      const sheet = await prisma.callSheet.create({
        data: {
          tenantId,
          projectId,
          name: `${name} — ${caller.fullName}`,
          description: description || null,
          assignedToId: caller.id,
          createdById: session.user.id,
          status: "ACTIVE",
          allottedDate,
          batchId,
          items: {
            create: chunk.map((lead, index) => ({
              projectLeadId: lead.id,
              sortOrder: index,
              status: "PENDING",
            })),
          },
        },
        include: { _count: { select: { items: true } } },
      });

      await prisma.projectLead.updateMany({
        where: { id: { in: chunk.map((l) => l.id) } },
        data: { assignedToId: caller.id, assignedAt: now },
      });

      await notifyUsers({
        tenantId,
        userIds: [caller.id],
        excludeUserIds: [session.user.id],
        type: "callsheet-assign",
        title: "New call sheet",
        body: `${sheet.name} · ${chunk.length} lead${chunk.length === 1 ? "" : "s"} · ${project.name}`,
        href: `/call-sheets/${sheet.id}`,
      });

      sheets.push({ ...sheet, callerName: caller.fullName });
    }

    const splitSummary = sheets.map((s) => ({
      callerId: s.assignedToId!,
      callerName: s.callerName,
      sheetId: s.id,
      sheetName: s.name,
      count: s._count.items,
    }));

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session.user.id,
        entityType: "call_sheet",
        entityId: batchId,
        action: "CREATE_BATCH",
        metadata: JSON.stringify({
          name,
          batchId,
          allottedDate: allottedDate.toISOString(),
          count: assignableLeads.length,
          skippedDuplicates: skippedDuplicates.length,
          splitSummary,
        }),
      },
    });

    return NextResponse.json({
      sheet: sheets[0],
      sheets,
      batchId,
      skippedDuplicates,
      splitSummary,
    });
  }

  const singleCaller = targetCallers[0] ?? null;

  const sheet = await prisma.callSheet.create({
    data: {
      tenantId,
      projectId,
      name,
      description: description || null,
      assignedToId: singleCaller?.id ?? null,
      createdById: session.user.id,
      status: "ACTIVE",
      allottedDate,
      items: {
        create: assignableLeads.map((lead, index) => ({
          projectLeadId: lead.id,
          sortOrder: index,
          status: "PENDING",
        })),
      },
    },
    include: { _count: { select: { items: true } } },
  });

  if (singleCaller) {
    await prisma.projectLead.updateMany({
      where: { id: { in: assignableLeads.map((l) => l.id) } },
      data: { assignedToId: singleCaller.id, assignedAt: now },
    });

    await notifyUsers({
      tenantId,
      userIds: [singleCaller.id],
      excludeUserIds: [session.user.id],
      type: "callsheet-assign",
      title: "New call sheet",
      body: `${name} · ${assignableLeads.length} lead${assignableLeads.length === 1 ? "" : "s"} · ${project.name}`,
      href: `/call-sheets/${sheet.id}`,
    });
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: session.user.id,
      entityType: "call_sheet",
      entityId: sheet.id,
      action: "CREATE",
      metadata: JSON.stringify({
        name,
        allottedDate: allottedDate.toISOString(),
        count: assignableLeads.length,
        skippedDuplicates: skippedDuplicates.length,
      }),
    },
  });

  return NextResponse.json({ sheet, sheets: [sheet], skippedDuplicates });
}
