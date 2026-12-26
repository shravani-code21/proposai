import type { ProjectBriefData } from "@/lib/project-brief-types";
import { formatInrShort } from "@/lib/ai-voice-agent";

function formatE164(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `+91${digits.slice(1)}`;
  return raw.startsWith("+") ? raw : `+${digits}`;
}

async function resolvePhoneNumberId(apiKey: string): Promise<string | null> {
  const envId = process.env.VAPI_PHONE_NUMBER_ID?.trim();
  if (envId) return envId;

  const res = await fetch("https://api.vapi.ai/phone-number", {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(6000),
  }).catch(() => null);

  if (!res?.ok) return null;
  const list = (await res.json().catch(() => [])) as Array<{ id?: string }>;
  return Array.isArray(list) && list[0]?.id ? list[0].id : null;
}

function buildVapiSystemPrompt(project: ProjectBriefData, customerName: string): string {
  const configs = project.configs
    .slice(0, 5)
    .map(
      (c) =>
        `${c.unitType}: ${c.available}/${c.total} available, ${formatInrShort(c.minPrice) ?? "N/A"} to ${formatInrShort(c.maxPrice) ?? "N/A"}`,
    )
    .join("; ");

  const faqs = (project.faqs ?? [])
    .slice(0, 8)
    .map((f) => `Q: ${f.question} -> A: ${f.answer}`)
    .join("\n");

  return [
    `You are a warm, natural-sounding Indian real-estate advisor calling ${customerName} about ${project.name} (${project.location || "prime location"}).`,
    `Speak like a real human: short 1-2 sentence turns, natural contractions, friendly and respectful. Never read bullet points aloud.`,
    `Your goal: confirm if they're looking to buy, answer any questions using the project details below, and offer to book a quick site visit or send the brochure on WhatsApp.`,
    `Project details: Type=${project.projectType}, RERA=${project.reraNumber ?? "Registered"}, Possession=${project.possessionDate ?? "On schedule"}, Payment Plan=${project.paymentPlan ?? "Flexible"}, Amenities=${project.amenities ?? "Clubhouse & landscaped greens"}, Highlights=${project.highlights ?? "Prime connectivity"}.`,
    configs ? `Configurations: ${configs}.` : "",
    faqs ? `FAQs:\n${faqs}` : "",
    `If they say they are not interested or ask not to call, politely thank them and end the call.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function startVapiOutboundCall(input: {
  customerPhone: string;
  customerName: string;
  project: ProjectBriefData;
  webhookUrl?: string;
}) {
  const apiKey = process.env.VAPI_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false as const, error: "VAPI_API_KEY is not configured in .env" };
  }

  const phoneNumberId = await resolvePhoneNumberId(apiKey);
  if (!phoneNumberId) {
    return {
      ok: false as const,
      error:
        "No Vapi phone number found. Add VAPI_PHONE_NUMBER_ID to .env or import/buy a phone number in your Vapi dashboard.",
    };
  }

  const firstName = input.customerName.trim().split(/\s+/)[0] || "there";
  const assistantId = process.env.VAPI_ASSISTANT_ID?.trim();

  const body: Record<string, unknown> = {
    phoneNumberId,
    customer: {
      number: formatE164(input.customerPhone),
      name: input.customerName,
    },
  };

  if (assistantId) {
    body.assistantId = assistantId;
    body.assistantOverrides = {
      firstMessage: `Hi ${firstName}, I'm calling from ${input.project.name}. Do you have a quick minute to chat about your home search?`,
      ...(input.webhookUrl ? { serverUrl: input.webhookUrl } : {}),
    };
  } else {
    body.assistant = {
      name: `${input.project.name} Advisor`,
      firstMessage: `Hi ${firstName}, I'm calling from ${input.project.name}. Do you have a quick minute to chat about your home search?`,
      model: {
        provider: "openai",
        model: "gpt-4o-mini",
        temperature: 0.5,
        messages: [
          {
            role: "system",
            content: buildVapiSystemPrompt(input.project, input.customerName),
          },
        ],
      },
      ...(input.webhookUrl ? { serverUrl: input.webhookUrl } : {}),
    };
  }

  try {
    const res = await fetch("https://api.vapi.ai/call", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      message?: string | string[];
      error?: string;
    };

    if (!res.ok) {
      const msg = Array.isArray(data.message)
        ? data.message.join(", ")
        : data.message || data.error || `Vapi HTTP ${res.status}`;
      return { ok: false as const, error: msg };
    }

    return { ok: true as const, callId: data.id ?? "", status: data.status ?? "queued" };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Vapi request failed",
    };
  }
}
