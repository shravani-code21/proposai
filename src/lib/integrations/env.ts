/** Optional integration credentials — never required for boot. */

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST);
}

export function emailFrom() {
  return process.env.EMAIL_FROM || process.env.SMTP_FROM || "PropOS <noreply@propos.local>";
}

export function metaConfigured() {
  return Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN);
}

export function metaPageToken() {
  return process.env.META_PAGE_ACCESS_TOKEN || "";
}

export function exotelConfigured() {
  return Boolean(
    process.env.EXOTEL_SID && process.env.EXOTEL_TOKEN && process.env.EXOTEL_CALLER_ID,
  );
}

export function vapiConfigured() {
  return Boolean(process.env.VAPI_API_KEY);
}

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export function storageConfigured() {
  return Boolean(
    process.env.S3_BUCKET && process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY,
  );
}

/** Local disk always works; S3 is optional upgrade. */
export function storageReady() {
  return true;
}

export function pushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function calendarConfigured() {
  return Boolean(process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.CALENDAR_ICS_ONLY === "true") || true;
}

export function aiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY) || true; // heuristic always on
}

export function portalFeedUrl(portal: "99acres" | "magicbricks") {
  if (portal === "99acres") return process.env.PORTAL_99ACRES_FEED_URL || "";
  return process.env.PORTAL_MAGICBRICKS_FEED_URL || "";
}

export function defaultIngestProjectId() {
  return process.env.LEAD_INGEST_DEFAULT_PROJECT_ID || "";
}

export function defaultIngestTenantId() {
  return process.env.LEAD_INGEST_DEFAULT_TENANT_ID || "";
}

export function webhookPublicBase() {
  return (
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    process.env.WEBHOOK_PUBLIC_URL ||
    ""
  ).replace(/\/$/, "");
}
