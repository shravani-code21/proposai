import { createHmac, timingSafeEqual } from "node:crypto";
import { metaConfigured } from "@/lib/integrations/env";

export function verifyMetaWebhookChallenge(input: {
  mode: string | null;
  token: string | null;
  challenge: string | null;
}) {
  const verify = process.env.META_VERIFY_TOKEN || "";
  if (input.mode === "subscribe" && input.token === verify && input.challenge) {
    return input.challenge;
  }
  return null;
}

export function verifyMetaSignature(rawBody: string, signatureHeader: string | null) {
  if (!metaConfigured()) return false;
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", process.env.META_APP_SECRET!)
    .update(rawBody)
    .digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(received, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export type MetaLeadField = { name: string; values: string[] };

export function parseMetaLeadFields(fields: MetaLeadField[]) {
  const map = Object.fromEntries(
    fields.map((f) => [f.name.toLowerCase(), (f.values || [])[0] || ""]),
  );
  return {
    fullName:
      map.full_name ||
      map["full name"] ||
      [map.first_name, map.last_name].filter(Boolean).join(" ") ||
      map.name ||
      "",
    phone: map.phone_number || map.phone || map.mobile || "",
    email: map.email || "",
    city: map.city || "",
  };
}
