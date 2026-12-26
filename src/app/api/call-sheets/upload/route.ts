import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { findDuplicateActiveCallers, startOfDay } from "@/lib/duplicate-leads";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { ingestLead, notifyIngestBatch } from "@/lib/integrations/lead-ingest";
import { notifyUsers } from "@/lib/integrations/notify";
import { parseLeadSpreadsheet } from "@/lib/spreadsheet";

const CALLER_ROLES = ["TELECALLER", "SALES_MANAGER", "FIELD_SALES"] as const;

function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
  return `+${digits}`;
}

function parseAssignedToIds(
  assignedToIdsRaw: string | null,
  assignedToId: string | null,
): { ok: true; ids: string[] } | { ok: false; error: string } {
  if (assignedToIdsRaw && assignedToIdsRaw.trim().length > 0) {
    try {
      const parsed = JSON.parse(assignedToIdsRaw);
      if (!Array.isArray(parsed) || !parsed.every((v) => typeof v === "string")) {
        return { ok: false, error: "assignedToIds must be a JSON array of caller IDs" };
      }
      const unique = [...new Set(parsed.map((id) => id.trim()).filter(Boolean))];
      if (unique.length > 0) return { ok: true, ids: unique };
    } catch {
      return { ok: false, error: "Invalid assignedToIds JSON" };
    }
  }
  return { ok: true, ids: assignedToId ? [assignedToId] : [] };
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!isManagerOpsRole(authz.user.role)) return forbidden();

  const tenantId = authz.user.tenantId;
  const form = await request.formData();
  const file = form.get("file");
  const projectId = String(form.get("projectId") ?? "");
  const assignedToId = String(form.get("assignedToId") ?? "").trim() || null;
  const assignedToIdsRaw = form.get("assignedToIds");
  const allottedDateRaw = String(form.get("allottedDate") ?? "").trim() || null;
  const sheetName = String(form.get("name") ?? "").trim();
  const preview = String(form.get("preview") ?? "") === "1";

  if (!(file instanceof File) || !projectId) {
    return badRequest("file and projectId are required");
  }

  const parsedIds = parseAssignedToIds(
    typeof assignedToIdsRaw === "string" ? assignedToIdsRaw : null,
    assignedToId,
  );
  if (!parsedIds.ok) return badRequest(parsedIds.error);
  const targetCallerIds = parsedIds.ids;
  const targetCallerSet = new Set(targetCallerIds);
  const allottedDate = startOfDay(allottedDateRaw);

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId },
  });
  if (!project) return notFound("Project not found");

  let parsed;
  try {
    parsed = await parseLeadSpreadsheet(file);
  } catch {
    return badRequest("Could not read this file. Use the sample Excel or a CSV.");
  }
  if (!parsed.mapping.fullName || !parsed.mapping.phone) {
    return badRequest(
      "Could not find name and phone columns. Download the sample sheet and match those fields.",
    );
  }

  if (preview) {
    const normalizedPhones = [
      ...new Set(
        parsed.rows
          .map((row) => normalizePhone(row.phone))
          .filter((phone): phone is string => Boolean(phone)),
      ),
    ];

    const duplicateWarnings: {
      contactId: string;
      fullName: string;
      phone: string;
      activeWith: string;
    }[] = [];

    if (normalizedPhones.length > 0) {
      const existingContacts = await prisma.contact.findMany({
        where: { tenantId, phone: { in: normalizedPhones } },
        select: { id: true },
      });
      if (existingContacts.length > 0) {
        const dupMap = await findDuplicateActiveCallers(
          tenantId,
          existingContacts.map((c) => c.id),
        );
        const seenContactIds = new Set<string>();
        for (const contact of existingContacts) {
          if (seenContactIds.has(contact.id)) continue;
          const info = dupMap.get(contact.id);
          if (!info) continue;
          const activeTouches =
            targetCallerSet.size > 0
              ? info.touches.filter((t) => !targetCallerSet.has(t.userId))
              : info.touches;
          if (activeTouches.length > 0) {
            seenContactIds.add(contact.id);
            duplicateWarnings.push({
              contactId: info.contactId,
              fullName: info.fullName,
              phone: info.phone,
              activeWith: [...new Set(activeTouches.map((t) => t.fullName))].join(", "),
            });
          }
        }
      }
    }

    return NextResponse.json({
      headers: parsed.headers,
      mapping: parsed.mapping,
      unmappedHeaders: parsed.unmappedHeaders,
      preview: parsed.rows.slice(0, 8),
      total: parsed.rows.length,
      duplicateWarnings,
    });
  }

  if (!sheetName) return badRequest("Call sheet name is required");

  let targetCallers: { id: string; fullName: string }[] = [];
  if (targetCallerIds.length > 0) {
    const callers = await prisma.user.findMany({
      where: {
        id: { in: targetCallerIds },
        tenantId,
        role: { in: [...CALLER_ROLES] },
        isActive: true,
      },
      select: { id: true, fullName: true },
    });
    const callerById = new Map(callers.map((c) => [c.id, c]));
    if (callerById.size !== targetCallerIds.length) {
      return notFound("Caller not found");
    }
    targetCallers = targetCallerIds.map((id) => callerById.get(id)!);
  }

  const isAutoShare = targetCallers.length > 1;
  const placeholderAssigneeId = targetCallers[0]?.id ?? null;

  const leadIds: string[] = [];
  const createdLeadIds = new Set<string>();
  const reusedLeadRows = new Map<string, (typeof parsed.rows)[number]>();
  const results: Awaited<ReturnType<typeof ingestLead>>[] = [];
  const errors: string[] = [];
  let created = 0;
  let reused = 0;

  for (let i = 0; i < parsed.rows.length; i++) {
    const row = parsed.rows[i];
    const result = await ingestLead({
      tenantId,
      projectId,
      fullName: row.fullName,
      phone: row.phone,
      email: row.email,
      city: row.city,
      source: row.source,
      subSource: row.subSource,
      notes: row.notes,
      budgetMin: row.budgetMin,
      budgetMax: row.budgetMax,
      preferredUnit: row.preferredUnit,
      stage: row.stage,
      assignedToId: placeholderAssigneeId,
      notify: false,
    });
    results.push(result);

    if (!result.ok) {
      errors.push(`Row ${i + 2}: name and phone are required`);
      continue;
    }

    leadIds.push(result.leadId);
    if (result.skipped) {
      reused += 1;
      if (!reusedLeadRows.has(result.leadId)) {
        reusedLeadRows.set(result.leadId, row);
      }
    } else {
      created += 1;
      createdLeadIds.add(result.leadId);
    }
  }

  const uniqueLeadIds = [...new Set(leadIds)];
  if (uniqueLeadIds.length === 0) {
    return NextResponse.json(
      { error: "No valid rows found", created, reused, errors: errors.slice(0, 20) },
      { status: 400 },
    );
  }

  const skippedDuplicates: { fullName: string; phone: string; activeWith: string }[] = [];
  let assignableLeadIds = uniqueLeadIds;

  if (targetCallerSet.size > 0) {
    const leadRecords = await prisma.projectLead.findMany({
      where: { id: { in: uniqueLeadIds }, tenantId },
      select: {
        id: true,
        contactId: true,
        contact: { select: { fullName: true, phone: true } },
      },
    });
    const leadById = new Map(leadRecords.map((l) => [l.id, l]));
    const dupMap = await findDuplicateActiveCallers(
      tenantId,
      [...new Set(leadRecords.map((l) => l.contactId))],
    );

    assignableLeadIds = [];
    const newlyCreatedSkippedIds: string[] = [];

    for (const leadId of uniqueLeadIds) {
      const lead = leadById.get(leadId);
      if (!lead) continue;
      const info = dupMap.get(lead.contactId);
      const conflictingSheetTouches =
        info?.touches.filter((t) => Boolean(t.sheetId) && !targetCallerSet.has(t.userId)) ?? [];
      if (conflictingSheetTouches.length > 0 && info) {
        skippedDuplicates.push({
          fullName: info.fullName,
          phone: info.phone,
          activeWith: [...new Set(conflictingSheetTouches.map((t) => t.fullName))].join(", "),
        });
        if (createdLeadIds.has(leadId)) {
          newlyCreatedSkippedIds.push(leadId);
        }
        continue;
      }
      assignableLeadIds.push(leadId);
    }

    if (newlyCreatedSkippedIds.length > 0) {
      await prisma.projectLead.updateMany({
        where: { id: { in: newlyCreatedSkippedIds } },
        data: { assignedToId: null },
      });
    }
  }

  if (assignableLeadIds.length === 0) {
    return NextResponse.json(
      {
        error: "All uploaded leads are already active with other callers",
        created,
        reused,
        skippedDuplicates,
        errors: errors.slice(0, 20),
      },
      { status: 400 },
    );
  }

  // Update metadata for reused assignable leads without overwriting assignedToId prematurely
  for (const leadId of assignableLeadIds) {
    const row = reusedLeadRows.get(leadId);
    if (!row) continue;
    await prisma.projectLead.update({
      where: { id: leadId },
      data: {
        ...(row.notes ? { notes: row.notes } : {}),
        ...(row.preferredUnit ? { preferredUnit: row.preferredUnit } : {}),
        ...(row.budgetMax != null ? { budgetMax: row.budgetMax } : {}),
        ...(row.budgetMin != null ? { budgetMin: row.budgetMin } : {}),
        ...(row.stage ? { stage: row.stage } : {}),
        ...(row.source ? { source: row.source } : {}),
        ...(row.subSource ? { subSource: row.subSource } : {}),
      },
    });
  }

  const now = new Date();

  if (isAutoShare) {
    const chunks: string[][] = targetCallers.map(() => []);
    assignableLeadIds.forEach((leadId, index) => {
      chunks[index % targetCallers.length].push(leadId);
    });

    const batchId = randomUUID();
    const createdSheets: {
      id: string;
      name: string;
      assignedToId: string;
      callerName: string;
      count: number;
    }[] = [];

    for (let i = 0; i < targetCallers.length; i++) {
      const caller = targetCallers[i];
      const chunk = chunks[i];
      if (chunk.length === 0) continue;

      const perCallerName = `${sheetName} — ${caller.fullName}`;
      const sheet = await prisma.callSheet.create({
        data: {
          tenantId,
          projectId,
          name: perCallerName,
          description: `Uploaded from ${file.name}`,
          assignedToId: caller.id,
          createdById: authz.user.id,
          status: "ACTIVE",
          allottedDate,
          batchId,
          items: {
            create: chunk.map((leadId, index) => ({
              projectLeadId: leadId,
              sortOrder: index,
              status: "PENDING",
            })),
          },
        },
      });

      await prisma.projectLead.updateMany({
        where: { id: { in: chunk } },
        data: { assignedToId: caller.id, assignedAt: now },
      });

      createdSheets.push({
        id: sheet.id,
        name: sheet.name,
        assignedToId: caller.id,
        callerName: caller.fullName,
        count: chunk.length,
      });
    }

    for (const item of createdSheets) {
      await notifyUsers({
        tenantId,
        userIds: [item.assignedToId],
        excludeUserIds: [authz.user.id],
        type: "callsheet-assign",
        title: "New call sheet",
        body: `${item.name} · ${item.count} lead${item.count === 1 ? "" : "s"} · ${project.name}`,
        href: `/call-sheets/${item.id}`,
      });
    }

    const splitSummary = createdSheets.map((s) => ({
      callerId: s.assignedToId,
      callerName: s.callerName,
      sheetId: s.id,
      sheetName: s.name,
      count: s.count,
    }));

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: authz.user.id,
        entityType: "call_sheet",
        entityId: batchId,
        action: "UPLOAD_BATCH",
        metadata: JSON.stringify({
          file: file.name,
          batchId,
          allottedDate: allottedDate.toISOString(),
          created,
          reused,
          skippedDuplicates: skippedDuplicates.length,
          splitSummary,
          mapping: parsed.mapping,
        }),
      },
    });

    return NextResponse.json({
      sheet: createdSheets[0],
      sheets: createdSheets,
      batchId,
      created,
      reused,
      skippedDuplicates,
      splitSummary,
      total: assignableLeadIds.length,
      mapping: parsed.mapping,
      errors: errors.slice(0, 20),
    });
  }

  const singleCaller = targetCallers[0] ?? null;
  if (singleCaller) {
    await prisma.projectLead.updateMany({
      where: { id: { in: assignableLeadIds } },
      data: { assignedToId: singleCaller.id, assignedAt: now },
    });
  }

  const sheet = await prisma.callSheet.create({
    data: {
      tenantId,
      projectId,
      name: sheetName,
      description: `Uploaded from ${file.name}`,
      assignedToId: singleCaller?.id ?? null,
      createdById: authz.user.id,
      status: "ACTIVE",
      allottedDate,
      items: {
        create: assignableLeadIds.map((leadId, index) => ({
          projectLeadId: leadId,
          sortOrder: index,
          status: "PENDING",
        })),
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: authz.user.id,
      entityType: "call_sheet",
      entityId: sheet.id,
      action: "UPLOAD",
      metadata: JSON.stringify({
        file: file.name,
        allottedDate: allottedDate.toISOString(),
        created,
        reused,
        skippedDuplicates: skippedDuplicates.length,
        mapping: parsed.mapping,
      }),
    },
  });

  await notifyIngestBatch({
    tenantId,
    projectId,
    sourceLabel: `Call sheet ${file.name}`,
    results,
  });

  if (singleCaller) {
    await notifyUsers({
      tenantId,
      userIds: [singleCaller.id],
      excludeUserIds: [authz.user.id],
      type: "callsheet-assign",
      title: "New call sheet",
      body: `${sheetName} · ${assignableLeadIds.length} lead${assignableLeadIds.length === 1 ? "" : "s"} · ${project.name}`,
      href: `/call-sheets/${sheet.id}`,
    });
  }

  return NextResponse.json({
    sheet: { id: sheet.id, name: sheet.name },
    sheets: [
      {
        id: sheet.id,
        name: sheet.name,
        assignedToId: singleCaller?.id ?? null,
        callerName: singleCaller?.fullName ?? "Unassigned pool",
        count: assignableLeadIds.length,
      },
    ],
    created,
    reused,
    skippedDuplicates,
    total: assignableLeadIds.length,
    mapping: parsed.mapping,
    errors: errors.slice(0, 20),
  });
}
