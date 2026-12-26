import { portalFeedUrl } from "@/lib/integrations/env";
import { ingestLead, notifyIngestBatch } from "@/lib/integrations/lead-ingest";

export type PortalId = "99acres" | "magicbricks";

type PortalLeadRow = {
  fullName: string;
  phone: string;
  email?: string;
  city?: string;
  notes?: string;
};

/** Parse simple CSV or line-delimited portal dumps. */
export function parsePortalFeed(text: string): PortalLeadRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const looksCsv = lines[0].toLowerCase().includes("name") || lines[0].includes(",");
  if (looksCsv && lines.length > 1) {
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    return lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = cols[i] ?? "";
      });
      return {
        fullName: row.name || row.full_name || row.contact || "",
        phone: row.phone || row.mobile || row.mob || "",
        email: row.email || "",
        city: row.city || "",
        notes: row.notes || row.project || "",
      };
    });
  }

  // phone|name|email
  return lines.map((line) => {
    const [phone, fullName, email, city] = line.split("|").map((s) => s.trim());
    return { phone, fullName: fullName || "Portal lead", email, city };
  });
}

export async function pullPortalFeed(input: {
  portal: PortalId;
  tenantId: string;
  projectId: string;
  feedBody?: string;
}) {
  let text = input.feedBody || "";
  const url = portalFeedUrl(input.portal);
  if (!text && url) {
    const res = await fetch(url, { headers: { Accept: "text/csv,text/plain,*/*" } });
    if (!res.ok) {
      return { ok: false as const, error: `Feed HTTP ${res.status}` };
    }
    text = await res.text();
  }
  if (!text) {
    return { ok: false as const, error: "no_feed_body_or_url" };
  }

  const rows = parsePortalFeed(text);
  let created = 0;
  let skipped = 0;
  const errors: string[] = [];
  const source = input.portal === "99acres" ? "PORTAL_99ACRES" : "PORTAL_MAGICBRICKS";

  const results: Awaited<ReturnType<typeof ingestLead>>[] = [];
  for (const row of rows) {
    const result = await ingestLead({
      tenantId: input.tenantId,
      projectId: input.projectId,
      fullName: row.fullName,
      phone: row.phone,
      email: row.email,
      city: row.city,
      notes: row.notes,
      source,
      subSource: input.portal,
      notify: false,
    });
    results.push(result);
    if (!result.ok) {
      errors.push(result.reason);
      continue;
    }
    if (result.skipped) skipped += 1;
    else created += 1;
  }

  await notifyIngestBatch({
    tenantId: input.tenantId,
    projectId: input.projectId,
    sourceLabel: input.portal === "99acres" ? "99acres sync" : "MagicBricks sync",
    results,
  });

  return { ok: true as const, created, skipped, errors: errors.slice(0, 20), total: rows.length };
}
