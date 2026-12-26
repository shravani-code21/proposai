import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { toCsv, type CsvColumn } from "@/lib/export";
import { formatDate } from "@/lib/format";
import { notifyRoles } from "@/lib/integrations/notify";
import { canExport, canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

type ExportRow = {
  contactName: string;
  phone: string;
  email: string;
  city: string;
  source: string;
  stage: string;
  preferredUnit: string;
  budgetMax: number | string;
  sheetStatus: string;
  disposition: string;
  attempts: number;
  lastContacted: string;
  nextFollowUp: string;
  notes: string;
  aiScore: number | string;
};

const CSV_COLUMNS: CsvColumn<ExportRow>[] = [
  { key: "contactName", header: "Contact Name" },
  { key: "phone", header: "Phone" },
  { key: "email", header: "Email" },
  { key: "city", header: "City" },
  { key: "source", header: "Source" },
  { key: "stage", header: "Stage" },
  { key: "preferredUnit", header: "Preferred Unit" },
  { key: "budgetMax", header: "Budget Max" },
  { key: "sheetStatus", header: "Sheet Status" },
  { key: "disposition", header: "Disposition" },
  { key: "attempts", header: "Attempts" },
  { key: "lastContacted", header: "Last Contacted" },
  { key: "nextFollowUp", header: "Next Follow-up" },
  { key: "notes", header: "Notes" },
  { key: "aiScore", header: "AI Score" },
];

function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "call-sheet"
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") ?? "xlsx").toLowerCase();
  const scope = (searchParams.get("scope") ?? "all").toLowerCase();

  if (format !== "xlsx" && format !== "csv") {
    return badRequest("Invalid format. Use xlsx or csv.");
  }
  if (scope !== "all" && scope !== "open" && scope !== "done") {
    return badRequest("Invalid scope. Use all, open, or done.");
  }

  const sheet = await prisma.callSheet.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      project: true,
      assignedTo: { select: { id: true, fullName: true } },
      items: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          projectLead: {
            include: { contact: true },
          },
        },
      },
    },
  });

  if (!sheet) return notFound("Call sheet not found");

  const telecallerAllowed =
    user.role === "TELECALLER" &&
    (sheet.assignedToId === user.id || sheet.assignedToId === null);

  if (!canExport(user.role) && !telecallerAllowed) {
    return forbidden("You do not have permission to export this call sheet");
  }

  const shouldMaskPhone = !canViewUnmaskedPhone(user.role) && user.role !== "TELECALLER";

  const filteredItems = sheet.items.filter((item) => {
    if (scope === "open") return item.status === "PENDING" || item.status === "OPEN";
    if (scope === "done") return item.status === "DONE" || item.status === "SKIPPED";
    return true;
  });

  const rows: ExportRow[] = filteredItems.map((item) => {
    const lead = item.projectLead;
    const contact = lead.contact;
    return {
      contactName: contact.fullName,
      phone: shouldMaskPhone ? maskPhone(contact.phone) : contact.phone,
      email: contact.email ?? "",
      city: contact.city ?? "",
      source: lead.source ?? contact.source ?? "",
      stage: lead.stage,
      preferredUnit: lead.preferredUnit ?? "",
      budgetMax: lead.budgetMax ?? "",
      sheetStatus: item.status,
      disposition: item.disposition ?? "",
      attempts: lead.attemptCount,
      lastContacted: lead.lastContactAt
        ? formatDate(lead.lastContactAt, "dd MMM yyyy HH:mm")
        : "",
      nextFollowUp: lead.nextFollowUpAt
        ? formatDate(lead.nextFollowUpAt, "dd MMM yyyy HH:mm")
        : "",
      notes: item.notes ?? lead.notes ?? "",
      aiScore: lead.aiScore ?? "",
    };
  });

  await audit(user, "call_sheet", id, "EXPORT", {
    format,
    scope,
    count: rows.length,
  });

  await notifyRoles({
    tenantId: user.tenantId,
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    type: "account-security",
    title: `Call sheet exported · ${sheet.name}`,
    body: `${user.fullName} exported ${rows.length} rows (${format.toUpperCase()}, scope: ${scope})`,
    href: "/admin/audit",
  });

  const baseName = `${slugifyFilename(sheet.name)}-${scope}`;

  if (format === "csv") {
    const csv = toCsv(rows, CSV_COLUMNS);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.csv"`,
      },
    });
  }

  const total = sheet.items.length;
  const pending = sheet.items.filter((i) => i.status === "PENDING").length;
  const open = sheet.items.filter((i) => i.status === "OPEN").length;
  const done = sheet.items.filter((i) => i.status === "DONE").length;
  const skipped = sheet.items.filter((i) => i.status === "SKIPPED").length;
  const interested = sheet.items.filter(
    (i) =>
      i.disposition === "INTERESTED" ||
      i.disposition === "POSSIBLE_BUYER" ||
      i.disposition === "SITE_VISIT",
  ).length;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = user.fullName;
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { header: "Field", key: "field", width: 24 },
    { header: "Value", key: "value", width: 40 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  summarySheet.addRows([
    { field: "Call Sheet", value: sheet.name },
    { field: "Project", value: sheet.project.name },
    { field: "Assigned Caller", value: sheet.assignedTo?.fullName ?? "Pool (Unassigned)" },
    { field: "Sheet Status", value: sheet.status },
    { field: "Export Scope", value: scope.toUpperCase() },
    { field: "Exported At", value: formatDate(new Date(), "dd MMM yyyy HH:mm") },
    { field: "Exported By", value: user.fullName },
    { field: "Total Leads", value: total },
    { field: "Pending", value: pending },
    { field: "Open (Retry)", value: open },
    { field: "Done", value: done },
    { field: "Skipped", value: skipped },
    { field: "Interested / Qualified", value: interested },
  ]);

  const leadsSheet = workbook.addWorksheet("Leads & Outcomes");
  leadsSheet.columns = [
    { header: "Contact Name", key: "contactName", width: 24 },
    { header: "Phone", key: "phone", width: 16 },
    { header: "Email", key: "email", width: 26 },
    { header: "City", key: "city", width: 16 },
    { header: "Source", key: "source", width: 16 },
    { header: "Stage", key: "stage", width: 14 },
    { header: "Preferred Unit", key: "preferredUnit", width: 16 },
    { header: "Budget Max", key: "budgetMax", width: 14 },
    { header: "Sheet Status", key: "sheetStatus", width: 14 },
    { header: "Disposition", key: "disposition", width: 18 },
    { header: "Attempts", key: "attempts", width: 10 },
    { header: "Last Contacted", key: "lastContacted", width: 18 },
    { header: "Next Follow-up", key: "nextFollowUp", width: 18 },
    { header: "Notes", key: "notes", width: 36 },
    { header: "AI Score", key: "aiScore", width: 10 },
  ];
  leadsSheet.getRow(1).font = { bold: true };
  leadsSheet.addRows(rows);

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${baseName}.xlsx"`,
    },
  });
}
