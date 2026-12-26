import { exotelConfigured } from "@/lib/integrations/env";

function exotelBase() {
  const subdomain = process.env.EXOTEL_SUBDOMAIN || "api";
  return `https://${subdomain}.exotel.com/v1/Accounts/${process.env.EXOTEL_SID}`;
}

function authHeader() {
  const raw = `${process.env.EXOTEL_SID}:${process.env.EXOTEL_TOKEN}`;
  return `Basic ${Buffer.from(raw).toString("base64")}`;
}

/** Connect agent phone to customer (click-to-call). */
export async function exotelClickToCall(input: {
  agentPhone: string;
  customerPhone: string;
  statusCallbackUrl?: string;
}) {
  if (!exotelConfigured()) {
    return { ok: false as const, error: "exotel_not_configured" };
  }

  const callerId = process.env.EXOTEL_CALLER_ID!;
  const body = new URLSearchParams({
    From: input.agentPhone.replace(/\D/g, ""),
    To: input.customerPhone.replace(/\D/g, ""),
    CallerId: callerId.replace(/\D/g, ""),
  });
  if (input.statusCallbackUrl) {
    body.set("StatusCallback", input.statusCallbackUrl);
  }

  try {
    const res = await fetch(`${exotelBase()}/Calls/connect.json`, {
      method: "POST",
      headers: {
        Authorization: authHeader(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    const data = (await res.json().catch(() => ({}))) as {
      Call?: { Sid?: string };
      RestException?: { Message?: string };
    };
    if (!res.ok) {
      return {
        ok: false as const,
        error: data.RestException?.Message || `Exotel HTTP ${res.status}`,
      };
    }
    return { ok: true as const, callSid: data.Call?.Sid };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "exotel_failed" };
  }
}

export type ExotelCdrPayload = {
  CallSid?: string;
  Status?: string;
  Duration?: string | number;
  RecordingUrl?: string;
  Direction?: string;
  From?: string;
  To?: string;
};
