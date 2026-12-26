import { prisma } from "@/lib/db";
import {
  emailConfigured,
  exotelConfigured,
  metaConfigured,
  portalFeedUrl,
  pushConfigured,
  storageConfigured,
  whatsappConfigured,
} from "@/lib/integrations/env";
import type { IntegrationCatalogItem, IntegrationProvider } from "@/lib/integrations/types";

function baseCatalog(): IntegrationCatalogItem[] {
  return [
    {
      provider: "EMAIL",
      name: "Transactional email",
      category: "Notifications",
      detail: "Password reset + preference-driven alerts (Resend).",
      setup: "RESEND_API_KEY · EMAIL_FROM",
      status: emailConfigured() ? "connected" : "needs_keys",
      hint: emailConfigured() ? undefined : "Logs links in dev until Resend is set",
    },
    {
      provider: "META",
      name: "Meta Lead Ads",
      category: "Lead intake",
      detail: "Webhook → ProjectLead with AI score + routing hooks.",
      setup: "META_APP_SECRET · META_VERIFY_TOKEN · META_PAGE_ACCESS_TOKEN",
      status: metaConfigured() ? "connected" : "needs_keys",
    },
    {
      provider: "PORTAL_99ACRES",
      name: "99acres feed",
      category: "Lead intake",
      detail: "Pull CSV/pipe feed into the same ingest pipeline as imports.",
      setup: "PORTAL_99ACRES_FEED_URL · or paste feed in Admin",
      status: portalFeedUrl("99acres") ? "connected" : "partial",
    },
    {
      provider: "PORTAL_MAGICBRICKS",
      name: "MagicBricks feed",
      category: "Lead intake",
      detail: "Partner dump / API body → lead ingest.",
      setup: "PORTAL_MAGICBRICKS_FEED_URL",
      status: portalFeedUrl("magicbricks") ? "connected" : "partial",
    },
    {
      provider: "EXOTEL",
      name: "Exotel telephony",
      category: "Calling",
      detail: "Click-to-call from call sheets + CDR webhook → CallLog.",
      setup: "EXOTEL_SID · EXOTEL_TOKEN · EXOTEL_CALLER_ID",
      status: exotelConfigured() ? "connected" : "needs_keys",
      hint: "Falls back to tel: dialer when unset",
    },
    {
      provider: "WHATSAPP",
      name: "WhatsApp Business",
      category: "Messaging",
      detail: "Template alerts for assignments and visit reminders.",
      setup: "WHATSAPP_TOKEN · WHATSAPP_PHONE_NUMBER_ID",
      status: whatsappConfigured() ? "connected" : "needs_keys",
    },
    {
      provider: "STORAGE",
      name: "Object storage",
      category: "Assets",
      detail: "Project vault + CP collateral (local disk; S3 optional).",
      setup: "S3_BUCKET · S3_ACCESS_KEY · S3_SECRET_KEY · S3_PUBLIC_URL",
      status: storageConfigured() ? "connected" : "ready_local",
      hint: "Local .data/assets works without S3",
    },
    {
      provider: "CALENDAR",
      name: "Calendar",
      category: "Field",
      detail: "ICS download + Google Calendar links for site visits.",
      setup: "Always on · optional GOOGLE_CALENDAR_CLIENT_ID",
      status: "ready_local",
    },
    {
      provider: "PUSH",
      name: "Web push",
      category: "Notifications",
      detail: "Browser push subscriptions for assignment alerts.",
      setup: "VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY",
      status: pushConfigured() ? "connected" : "needs_keys",
    },
    {
      provider: "AI",
      name: "AI scoring",
      category: "Intelligence",
      detail: "Lead AI-hot score + call disposition analysis (heuristic; OpenAI optional).",
      setup: "OPENAI_API_KEY (optional)",
      status: process.env.OPENAI_API_KEY ? "connected" : "ready_local",
    },
  ];
}

export async function getIntegrationCatalog(tenantId?: string | null) {
  const items = baseCatalog();
  if (!tenantId) return items;

  const rows = await prisma.integrationAccount.findMany({ where: { tenantId } });
  const byProvider = new Map(rows.map((r) => [r.provider, r]));

  return items.map((item) => {
    const row = byProvider.get(item.provider);
    return {
      ...item,
      lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
      lastError: row?.lastError ?? null,
      dbStatus: row?.status ?? null,
    };
  });
}

export async function upsertIntegrationStatus(input: {
  tenantId: string;
  provider: IntegrationProvider;
  status: string;
  lastError?: string | null;
  configJson?: string | null;
  touched?: boolean;
}) {
  return prisma.integrationAccount.upsert({
    where: {
      tenantId_provider: { tenantId: input.tenantId, provider: input.provider },
    },
    create: {
      tenantId: input.tenantId,
      provider: input.provider,
      status: input.status,
      lastError: input.lastError ?? null,
      configJson: input.configJson ?? null,
      lastSyncAt: input.touched ? new Date() : null,
    },
    update: {
      status: input.status,
      lastError: input.lastError ?? null,
      ...(input.configJson !== undefined ? { configJson: input.configJson } : {}),
      ...(input.touched ? { lastSyncAt: new Date() } : {}),
    },
  });
}
