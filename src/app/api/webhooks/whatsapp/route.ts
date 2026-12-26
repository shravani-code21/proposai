import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { analyzeCallHeuristic } from "@/lib/integrations/ai-score";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { defaultIngestTenantId } from "@/lib/integrations/env";
import { verifyMetaSignature, verifyMetaWebhookChallenge } from "@/lib/integrations/meta";
import { putCallRecording } from "@/lib/integrations/recordings";
import { downloadWhatsAppMedia } from "@/lib/integrations/whatsapp";

type WhatsAppCallEvent = {
  id?: string;
  event?: string;
  direction?: string;
  from?: string;
  to?: string;
  start_time?: string | number;
  end_time?: string | number;
  duration?: string | number;
  status?: string;
  recording?: {
    media_id?: string;
    mime_type?: string;
  };
  media_id?: string;
};

type WhatsAppWebhookPayload = {
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        calls?: WhatsAppCallEvent[];
        statuses?: unknown[];
        messages?: unknown[];
      };
    }>;
  }>;
};

function lastTenDigits(raw: string | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function parseTimestamp(value: string | number | undefined): Date | null {
  if (value == null || value === "") return null;
  const num = Number(value);
  if (Number.isFinite(num) && num > 0) {
    return new Date(num > 10_000_000_000 ? num : num * 1000);
  }
  const dt = new Date(String(value));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/** Meta webhook verification challenge for WhatsApp Business Calling API. */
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

/**
 * Receive Meta WhatsApp Business Calling API webhook events:
 * - `terminate`: records exact call duration, direction, and timestamps in CallLog
 * - `call_recording_available`: downloads the `.ogg` audio via Graph API and stores it locally
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (process.env.META_APP_SECRET && !verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const tenantFilter = defaultIngestTenantId() || undefined;
  let processed = 0;
  let recordingsSaved = 0;
  const touchedTenants = new Set<string>();

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const calls = change.value?.calls ?? [];
      for (const call of calls) {
        const callId = call.id?.trim();
        if (!callId) continue;

        const eventName = (call.event ?? "").toLowerCase();
        const isOutbound =
          (call.direction ?? "").toUpperCase().includes("BUSINESS") ||
          (call.direction ?? "").toUpperCase() === "OUTBOUND";
        const customerRaw = isOutbound ? call.to : call.from;
        const tail = lastTenDigits(customerRaw);

        // Find existing call log by externalId first.
        let log = await prisma.callLog.findFirst({
          where: { externalId: callId },
          include: { projectLead: { select: { id: true, tenantId: true } } },
        });

        // Otherwise match the lead by the customer's last 10 phone digits.
        let leadTenantId = log?.projectLead.tenantId ?? null;
        if (!log && tail.length >= 8) {
          const lead = await prisma.projectLead.findFirst({
            where: {
              ...(tenantFilter ? { tenantId: tenantFilter } : {}),
              contact: { phone: { endsWith: tail } },
            },
            orderBy: { updatedAt: "desc" },
            select: { id: true, tenantId: true, assignedToId: true },
          });

          if (lead) {
            const fallbackUserId =
              lead.assignedToId ??
              (
                await prisma.user.findFirst({
                  where: { tenantId: lead.tenantId, isActive: true },
                  orderBy: { createdAt: "asc" },
                  select: { id: true },
                })
              )?.id;

            if (fallbackUserId) {
              const startAt = parseTimestamp(call.start_time) ?? new Date();
              log = await prisma.callLog.create({
                data: {
                  projectLeadId: lead.id,
                  userId: fallbackUserId,
                  direction: isOutbound ? "OUTBOUND" : "INBOUND",
                  provider: "WHATSAPP",
                  externalId: callId,
                  outcome: (call.status || eventName || "WHATSAPP_CALL").toUpperCase(),
                  calledAt: startAt,
                  notes: "WhatsApp Business Calling API",
                },
                include: { projectLead: { select: { id: true, tenantId: true } } },
              });
              leadTenantId = lead.tenantId;
            }
          }
        }

        if (!log || !leadTenantId) continue;
        touchedTenants.add(leadTenantId);

        const startAt = parseTimestamp(call.start_time);
        const endAt = parseTimestamp(call.end_time);
        let durationSec: number | null =
          call.duration != null && call.duration !== ""
            ? Math.max(0, Math.round(Number(call.duration)))
            : null;
        if (durationSec == null && startAt && endAt && endAt.getTime() >= startAt.getTime()) {
          durationSec = Math.round((endAt.getTime() - startAt.getTime()) / 1000);
        }

        const updateData: {
          durationSec?: number;
          outcome?: string;
          provider: string;
          recordingUrl?: string;
        } = { provider: "WHATSAPP" };

        if (durationSec != null && Number.isFinite(durationSec)) {
          updateData.durationSec = durationSec;
        }
        if (call.status || eventName === "terminate") {
          updateData.outcome = (call.status || "COMPLETED").toUpperCase();
        }

        // Download recording audio when Meta reports `call_recording_available`.
        const mediaId = call.recording?.media_id || call.media_id;
        if (eventName === "call_recording_available" && mediaId) {
          const media = await downloadWhatsAppMedia(mediaId);
          if (media.ok) {
            const stored = await putCallRecording({
              tenantId: leadTenantId,
              callLogId: log.id,
              fileName: `wa-${callId}.ogg`,
              mimeType: media.mimeType || call.recording?.mime_type || "audio/ogg",
              bytes: media.bytes,
            });
            updateData.recordingUrl = stored.url;
            recordingsSaved += 1;
          }
        }

        const updated = await prisma.callLog.update({
          where: { id: log.id },
          data: updateData,
        });

        const analysis = analyzeCallHeuristic({
          disposition: updated.outcome,
          notes: updated.notes,
          durationSec: updated.durationSec,
        });

        await Promise.all([
          prisma.callAiAnalysis.upsert({
            where: { callLogId: log.id },
            create: { callLogId: log.id, ...analysis },
            update: analysis,
          }),
          prisma.projectLead.update({
            where: { id: log.projectLeadId },
            data: { lastContactAt: updated.calledAt },
          }),
        ]);

        processed += 1;
      }
    }
  }

  for (const tenantId of touchedTenants) {
    await upsertIntegrationStatus({
      tenantId,
      provider: "WHATSAPP",
      status: "CONNECTED",
      touched: true,
    });
  }

  return NextResponse.json({ ok: true, processed, recordingsSaved });
}
