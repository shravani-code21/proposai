import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { analyzeCallHeuristic } from "@/lib/integrations/ai-score";
import type { ExotelCdrPayload } from "@/lib/integrations/exotel";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";

/** CDR / status callback from Exotel. Matches CallLog by externalId (CallSid). */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  let payload: ExotelCdrPayload = {};

  if (contentType.includes("application/json")) {
    payload = (await request.json().catch(() => ({}))) as ExotelCdrPayload;
  } else {
    const form = await request.formData().catch(() => null);
    if (form) {
      payload = {
        CallSid: String(form.get("CallSid") || form.get("CallSid") || ""),
        Status: String(form.get("Status") || form.get("DialCallStatus") || ""),
        Duration: String(form.get("Duration") || form.get("DialCallDuration") || ""),
        RecordingUrl: String(form.get("RecordingUrl") || ""),
        Direction: String(form.get("Direction") || ""),
        From: String(form.get("From") || ""),
        To: String(form.get("To") || ""),
      };
    }
  }

  const sid = payload.CallSid?.trim();
  if (!sid) {
    return NextResponse.json({ error: "CallSid required" }, { status: 400 });
  }

  const durationSec = payload.Duration != null ? Number(payload.Duration) || null : null;
  const log = await prisma.callLog.findFirst({ where: { externalId: sid } });

  if (log) {
    const analysis = analyzeCallHeuristic({
      disposition: payload.Status || log.outcome,
      notes: log.notes,
      durationSec,
    });

    await prisma.callLog.update({
      where: { id: log.id },
      data: {
        durationSec: durationSec ?? log.durationSec,
        recordingUrl: payload.RecordingUrl || log.recordingUrl,
        outcome: payload.Status || log.outcome,
        provider: "EXOTEL",
      },
    });

    await prisma.callAiAnalysis.upsert({
      where: { callLogId: log.id },
      create: { callLogId: log.id, ...analysis },
      update: analysis,
    });

    const lead = await prisma.projectLead.findUnique({ where: { id: log.projectLeadId } });
    if (lead) {
      await upsertIntegrationStatus({
        tenantId: lead.tenantId,
        provider: "EXOTEL",
        status: "CONNECTED",
        touched: true,
      });
    }
  }

  return NextResponse.json({ ok: true, matched: Boolean(log) });
}
