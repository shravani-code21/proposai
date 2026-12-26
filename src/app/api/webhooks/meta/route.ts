import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ingestLead } from "@/lib/integrations/lead-ingest";
import {
  parseMetaLeadFields,
  verifyMetaSignature,
  verifyMetaWebhookChallenge,
} from "@/lib/integrations/meta";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import {
  defaultIngestProjectId,
  defaultIngestTenantId,
  metaPageToken,
} from "@/lib/integrations/env";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const challenge = verifyMetaWebhookChallenge({
    mode: url.searchParams.get("hub.mode"),
    token: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
  });
  if (challenge) return new NextResponse(challenge, { status: 200 });
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  // Allow unsigned only when META_APP_SECRET unset (local stub testing).
  if (process.env.META_APP_SECRET && !verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: {
    entry?: {
      changes?: {
        value?: {
          leadgen_id?: string;
          form_id?: string;
          page_id?: string;
        };
      }[];
    }[];
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const tenantId = defaultIngestTenantId() || (await firstTenantId());
  const projectId = defaultIngestProjectId() || (await firstProjectId(tenantId));
  if (!tenantId || !projectId) {
    return NextResponse.json({ error: "No tenant/project for ingest" }, { status: 503 });
  }

  let created = 0;
  const token = metaPageToken();

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const leadgenId = change.value?.leadgen_id;
      if (!leadgenId) continue;

      let fields: { name: string; values: string[] }[] = [];
      if (token) {
        const leadRes = await fetch(
          `https://graph.facebook.com/v19.0/${leadgenId}?access_token=${token}`,
        );
        const leadJson = (await leadRes.json().catch(() => ({}))) as {
          field_data?: { name: string; values: string[] }[];
        };
        fields = leadJson.field_data || [];
      }

      const parsed = parseMetaLeadFields(fields);
      if (!parsed.phone && !parsed.fullName) {
        // Stub lead when Graph fetch unavailable (local verify).
        parsed.fullName = `Meta lead ${leadgenId.slice(-6)}`;
        parsed.phone = `99999${leadgenId.replace(/\D/g, "").slice(-5)}`.padEnd(10, "0");
      }

      const result = await ingestLead({
        tenantId,
        projectId,
        fullName: parsed.fullName || "Meta lead",
        phone: parsed.phone,
        email: parsed.email || null,
        city: parsed.city || null,
        source: "FACEBOOK",
        subSource: change.value?.form_id || "leadgen",
        notes: `meta leadgen ${leadgenId}`,
      });
      if (result.ok && !result.skipped) created += 1;
    }
  }

  await upsertIntegrationStatus({
    tenantId,
    provider: "META",
    status: "CONNECTED",
    touched: true,
  });

  return NextResponse.json({ ok: true, created });
}

async function firstTenantId() {
  const t = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
  return t?.id ?? null;
}

async function firstProjectId(tenantId: string | null) {
  if (!tenantId) return null;
  const p = await prisma.project.findFirst({
    where: { tenantId, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
  });
  return p?.id ?? null;
}
