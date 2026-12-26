import ExcelJS from "exceljs";

export type LeadImportField =
  | "fullName"
  | "phone"
  | "email"
  | "city"
  | "source"
  | "subSource"
  | "budgetMin"
  | "budgetMax"
  | "preferredUnit"
  | "notes"
  | "stage"
  | "project";

export type MappedLeadRow = {
  fullName: string;
  phone: string;
  email: string | null;
  city: string | null;
  source: string;
  subSource: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  preferredUnit: string | null;
  notes: string | null;
  stage: string | null;
  project: string | null;
};

export type SpreadsheetParseResult = {
  headers: string[];
  mapping: Partial<Record<LeadImportField, string>>;
  rows: MappedLeadRow[];
  unmappedHeaders: string[];
};

const FIELD_ALIASES: Record<LeadImportField, string[]> = {
  fullName: [
    "name",
    "full name",
    "fullname",
    "customer name",
    "lead name",
    "buyer name",
    "client name",
    "contact name",
    "prospect name",
    "customer",
    "lead",
    "buyer",
  ],
  phone: [
    "phone",
    "mobile",
    "mobile no",
    "mobile number",
    "phone number",
    "contact no",
    "contact number",
    "contact",
    "whatsapp",
    "whatsapp no",
    "cell",
    "telephone",
    "tel",
    "mob",
  ],
  email: ["email", "email id", "e mail", "mail", "email address"],
  city: ["city", "location", "area", "locality", "place"],
  source: ["source", "lead source", "channel", "origin", "enquiry source"],
  subSource: ["sub source", "subsource", "campaign", "ad set", "medium", "utm campaign"],
  budgetMin: ["budget min", "min budget", "budget from", "minimum budget"],
  budgetMax: ["budget", "budget max", "max budget", "budget to", "maximum budget", "budget inr"],
  preferredUnit: [
    "preferred unit",
    "configuration",
    "config",
    "bhk",
    "unit type",
    "typology",
    "requirement",
    "interested in",
  ],
  notes: ["notes", "remarks", "comment", "comments", "remark", "feedback", "description"],
  stage: ["stage", "lead stage", "status", "lead status"],
  project: ["project", "project name", "development", "property"],
};

const SOURCE_MAP: Record<string, string> = {
  facebook: "FACEBOOK",
  fb: "FACEBOOK",
  meta: "FACEBOOK",
  instagram: "FACEBOOK",
  "google ads": "GOOGLE_ADS",
  google: "GOOGLE_ADS",
  adwords: "GOOGLE_ADS",
  website: "WEBSITE",
  web: "WEBSITE",
  "cold call": "COLD_CALL",
  coldcall: "COLD_CALL",
  referral: "REFERRAL",
  "channel partner": "CHANNEL_PARTNER",
  cp: "CHANNEL_PARTNER",
  "99acres": "PORTAL_99ACRES",
  "portal 99acres": "PORTAL_99ACRES",
  acres: "PORTAL_99ACRES",
  "walk in": "WALK_IN",
  walkin: "WALK_IN",
  "walk-in": "WALK_IN",
};

const STAGE_MAP: Record<string, string> = {
  new: "NEW",
  contacted: "CONTACTED",
  qualified: "QUALIFIED",
  "site visit": "SITE_VISIT",
  sitevisit: "SITE_VISIT",
  negotiation: "NEGOTIATION",
  token: "TOKEN",
  booked: "BOOKED",
  lost: "LOST",
};

export const SAMPLE_HEADERS = [
  "Customer Name",
  "Mobile Number",
  "Email",
  "City",
  "Lead Source",
  "Campaign",
  "Budget",
  "Configuration",
  "Stage",
  "Remarks",
];

export const SAMPLE_ROWS = [
  ["Aarav Mehta", "9876543210", "aarav@example.com", "Pune", "Facebook", "Skyline Dec", "1.2 Cr", "3 BHK", "New", "Wants east facing"],
  ["Priya Shah", "9123456780", "priya@example.com", "Pune", "99acres", "Portal list", "85 L", "2 BHK", "Contacted", "Call after 6 pm"],
  ["Rohan Iyer", "9988776655", "", "Mumbai", "Walk-in", "", "2 Cr", "4 BHK", "Site visit", "Visited with family"],
];

function normalizeHeader(value: string) {
  return value
    .toLowerCase()
    .replace(/[_./-]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("hyperlink" in value && "text" in value) return String(value.text ?? "").trim();
  }
  return String(value).trim();
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let current = "";
  let row: string[] = [];
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const next = input[i + 1];
    if (quoted) {
      if (char === '"' && next === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === "," || char === "\t") {
      row.push(current.trim());
      current = "";
      continue;
    }
    if (char === "\n") {
      row.push(current.trim());
      if (row.some((cell) => cell)) rows.push(row);
      row = [];
      current = "";
      continue;
    }
    if (char !== "\r") current += char;
  }
  row.push(current.trim());
  if (row.some((cell) => cell)) rows.push(row);
  return rows;
}

async function tableFromFile(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (name.endsWith(".csv") || file.type.includes("csv") || file.type === "text/plain") {
    return parseCsv(buffer.toString("utf8"));
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as never);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const table: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      values[colNumber - 1] = cellText(cell.value);
    });
    if (values.some((cell) => cell)) table.push(values.map((cell) => cell ?? ""));
  });
  return table;
}

function scoreAlias(header: string, alias: string) {
  if (header === alias) return 100;
  if (header.startsWith(alias) || header.endsWith(alias)) return 80;
  if (header.includes(alias)) return 60;
  return 0;
}

export function mapHeaders(headers: string[]): Partial<Record<LeadImportField, string>> {
  const mapping: Partial<Record<LeadImportField, string>> = {};
  const used = new Set<string>();
  const normalized = headers.map((header) => ({ header, key: normalizeHeader(header) }));

  (Object.keys(FIELD_ALIASES) as LeadImportField[]).forEach((field) => {
    let best: { header: string; score: number } | null = null;
    for (const item of normalized) {
      if (!item.key || used.has(item.header)) continue;
      const score = Math.max(...FIELD_ALIASES[field].map((alias) => scoreAlias(item.key, alias)));
      if (score > 0 && (!best || score > best.score)) best = { header: item.header, score };
    }
    if (best) {
      mapping[field] = best.header;
      used.add(best.header);
    }
  });

  return mapping;
}

export function parseBudget(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const text = raw.toLowerCase().replace(/,/g, "").trim();
  if (!text) return null;
  const match = text.match(/(\d+(?:\.\d+)?)\s*(cr|crore|l|lac|lakh|k)?/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = match[2];
  if (unit === "cr" || unit === "crore") return Math.round(amount * 10_000_000);
  if (unit === "l" || unit === "lac" || unit === "lakh") return Math.round(amount * 100_000);
  if (unit === "k") return Math.round(amount * 1_000);
  return Math.round(amount);
}

export function normalizeSource(raw: string | null | undefined) {
  const key = normalizeHeader(raw ?? "");
  if (!key) return "BULK_IMPORT";
  return SOURCE_MAP[key] ?? key.replace(/\s+/g, "_").toUpperCase();
}

export function normalizeStage(raw: string | null | undefined) {
  const key = normalizeHeader(raw ?? "");
  if (!key) return null;
  return STAGE_MAP[key] ?? key.replace(/\s+/g, "_").toUpperCase();
}

function valueFor(row: Record<string, string>, header: string | undefined) {
  if (!header) return "";
  return (row[header] ?? "").trim();
}

export async function parseLeadSpreadsheet(file: File): Promise<SpreadsheetParseResult> {
  const table = await tableFromFile(file);
  if (table.length < 2) {
    return { headers: [], mapping: {}, rows: [], unmappedHeaders: [] };
  }

  const headers = table[0].map((header, index) => header || `Column ${index + 1}`);
  const mapping = mapHeaders(headers);
  const unmappedHeaders = headers.filter((header) => !Object.values(mapping).includes(header));

  const rows = table.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = cells[index] ?? "";
    });

    const budgetMax = parseBudget(valueFor(record, mapping.budgetMax));
    const budgetMin = parseBudget(valueFor(record, mapping.budgetMin));
    const notes = valueFor(record, mapping.notes) || null;
    const extraNotes = unmappedHeaders
      .map((header) => {
        const value = valueFor(record, header);
        return value ? `${header}: ${value}` : "";
      })
      .filter(Boolean);

    return {
      fullName: valueFor(record, mapping.fullName),
      phone: valueFor(record, mapping.phone),
      email: valueFor(record, mapping.email) || null,
      city: valueFor(record, mapping.city) || null,
      source: normalizeSource(valueFor(record, mapping.source)),
      subSource: valueFor(record, mapping.subSource) || null,
      budgetMin,
      budgetMax,
      preferredUnit: valueFor(record, mapping.preferredUnit) || null,
      notes: [notes, extraNotes.length ? extraNotes.join(" · ") : null].filter(Boolean).join(" · ") || null,
      stage: normalizeStage(valueFor(record, mapping.stage)),
      project: valueFor(record, mapping.project) || null,
    } satisfies MappedLeadRow;
  });

  return { headers, mapping, rows, unmappedHeaders };
}

export async function buildSampleWorkbook() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Call sheet");
  sheet.addRow(SAMPLE_HEADERS);
  SAMPLE_ROWS.forEach((row) => sheet.addRow(row));
  sheet.getRow(1).font = { bold: true };
  sheet.columns = SAMPLE_HEADERS.map((header) => ({ header, width: Math.max(16, header.length + 4) }));
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
