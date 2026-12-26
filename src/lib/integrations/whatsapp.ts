import { whatsappConfigured } from "@/lib/integrations/env";

export async function sendWhatsAppTemplate(input: {
  toPhone: string;
  template: string;
  bodyParams?: string[];
  language?: string;
}) {
  if (!whatsappConfigured()) {
    console.info(
      `[PropOS WhatsApp] skip (no credentials): ${input.template} → ${input.toPhone}`,
    );
    return { ok: false as const, error: "whatsapp_not_configured" };
  }

  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const token = process.env.WHATSAPP_TOKEN!;
  const to = input.toPhone.replace(/\D/g, "");

  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: input.template,
          language: { code: input.language || "en" },
          components: input.bodyParams?.length
            ? [
                {
                  type: "body",
                  parameters: input.bodyParams.map((text) => ({ type: "text", text })),
                },
              ]
            : undefined,
        },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      return { ok: false as const, error: data.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true as const, messageId: data.messages?.[0]?.id };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "whatsapp_failed" };
  }
}

/** Free-form text (only within 24h customer care window). */
export async function sendWhatsAppText(input: { toPhone: string; body: string }) {
  if (!whatsappConfigured()) {
    return { ok: false as const, error: "whatsapp_not_configured" };
  }
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const token = process.env.WHATSAPP_TOKEN!;
  const to = input.toPhone.replace(/\D/g, "");

  const res = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: input.body },
    }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return { ok: false as const, error: data.error?.message || `HTTP ${res.status}` };
  }
  return { ok: true as const };
}

/** Send a PDF / document directly via Meta WhatsApp Cloud API. */
export async function sendWhatsAppDocument(input: {
  toPhone: string;
  documentUrl: string;
  filename: string;
  caption?: string;
}) {
  if (!whatsappConfigured()) {
    return { ok: false as const, error: "whatsapp_not_configured" };
  }
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const token = process.env.WHATSAPP_TOKEN!;
  const to = input.toPhone.replace(/\D/g, "");

  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "document",
        document: {
          link: input.documentUrl,
          filename: input.filename,
          ...(input.caption ? { caption: input.caption } : {}),
        },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      return { ok: false as const, error: data.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true as const, messageId: data.messages?.[0]?.id };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "whatsapp_failed" };
  }
}

/**
 * Download media (such as WhatsApp Business Calling API `.ogg` call recordings)
 * using the `media_id` supplied by Meta's `call_recording_available` webhook.
 */
export async function downloadWhatsAppMedia(mediaId: string) {
  if (!whatsappConfigured()) {
    return { ok: false as const, error: "whatsapp_not_configured" };
  }

  const token = process.env.WHATSAPP_TOKEN!;
  try {
    const metaRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(mediaId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    const metaJson = (await metaRes.json().catch(() => ({}))) as {
      url?: string;
      mime_type?: string;
      error?: { message?: string };
    };
    if (!metaRes.ok || !metaJson.url) {
      return {
        ok: false as const,
        error: metaJson.error?.message || `Media lookup HTTP ${metaRes.status}`,
      };
    }

    const audioRes = await fetch(metaJson.url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!audioRes.ok) {
      return { ok: false as const, error: `Media download HTTP ${audioRes.status}` };
    }

    const bytes = Buffer.from(await audioRes.arrayBuffer());
    return {
      ok: true as const,
      bytes,
      mimeType: metaJson.mime_type || audioRes.headers.get("content-type") || "audio/ogg",
    };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "whatsapp_media_download_failed",
    };
  }
}
