import { NextResponse } from "next/server";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { ingestLead, notifyIngestBatch } from "@/lib/integrations/lead-ingest";
import { notifyUsers } from "@/lib/integrations/notify";
import { parseLeadSpreadsheet } from "@/lib/spreadsheet";

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!isManagerOpsRole(authz.user.role)) return forbidden();

  const form = await request.formData();
  const file = form.get("file");
  const projectId = String(form.get("projectId") ?? "");
  if (!(file instanceof File) || !projectId) {
    return badRequest("file and projectId are required");
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId: authz.user.tenantId },
  });
  if (!project) return notFound("Project not found");

  let parsed;
  try {
    parsed = await parseLeadSpreadsheet(file);
  } catch {
    return badRequest("Could not read this file. Use the sample Excel or a CSV.");
  }
  if (!parsed.mapping.fullName || !parsed.mapping.phone) {
    return badRequest("Could not find name and phone columns. Download the sample sheet and match those fields.");
  }

  let created = 0;
  let skipped = 0;
  const errors: string[] = [];
  const results: Awaited<ReturnType<typeof ingestLead>>[] = [];

  for (let i = 0; i < parsed.rows.length; i++) {
    const row = parsed.rows[i];
    const result = await ingestLead({
      tenantId: authz.user.tenantId,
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
      notify: false,
    });
    results.push(result);

    if (!result.ok) {
      skipped += 1;
      errors.push(`Row ${i + 2}: name and phone are required`);
      continue;
    }
    if (result.skipped) skipped += 1;
    else created += 1;
  }

  await prisma.auditLog.create({
    data: {
      tenantId: authz.user.tenantId,
      userId: authz.user.id,
      entityType: "import",
      entityId: projectId,
      action: "BULK_LEAD_IMPORT",
      metadata: JSON.stringify({ created, skipped, file: file.name, mapping: parsed.mapping }),
    },
  });

  await notifyIngestBatch({
    tenantId: authz.user.tenantId,
    projectId,
    sourceLabel: `Import ${file.name}`,
    results,
  });
  await notifyUsers({
    tenantId: authz.user.tenantId,
    userIds: [authz.user.id],
    type: "import-done",
    title: "Lead import finished",
    body: `${file.name} → ${project.name}: ${created} created, ${skipped} skipped${
      errors.length ? `, ${errors.length} rows with errors` : ""
    }.`,
    href: "/leads",
  });

  return NextResponse.json({
    created,
    skipped,
    mapping: parsed.mapping,
    errors: errors.slice(0, 20),
  });
}
