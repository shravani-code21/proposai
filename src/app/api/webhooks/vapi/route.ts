import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { analyzeCallHeuristic } from "@/lib/integrations/ai-score";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";

type VapiWebhookBody = {
  message?: {
    type?: string;
    call?: { id?: string; status?: string };
    transcript?: string;
    summary?: string;
    recordingUrl?: string;
    durationSeconds?: number;
    endedReason?: string;
  };
};

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as VapiWebhookBody | null;
  const msg = payload?.message;
  const callId = msg?.call?.id?.trim();

  if (!callId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const log = await prisma.callLog.findFirst({
    where: { externalId: callId },
    include: { projectLead: { select: { tenantId: true } } },
  });

  if (!log) {
    return NextResponse.json({ ok: true, unmatched: true });
  }

  const durationSec =
    typeof msg?.durationSeconds === "number" ? Math.round(msg.durationSeconds) : null;
  const outcome =
    msg?.endedReason || msg?.call?.status || (msg?.type === "end-of-call-report" ? "COMPLETED" : log.outcome);
  const notes = [msg?.summary, msg?.transcript].filter(Boolean).join("\n\n") || log.notes;

  const analysis = analyzeCallHeuristic({
    disposition: outcome,
    notes,
    durationSec,
  });

  await prisma.callLog.update({
    where: { id: log.id },
    data: {
      outcome,
      durationSec: durationSec ?? log.durationSec,
      recordingUrl: msg?.recordingUrl || log.recordingUrl,
      notes,
      aiAnalysis: {
        upsert: {
          create: analysis,
          update: analysis,
        },
      },
    },
  });

  await prisma.projectLead.update({
    where: { id: log.projectLeadId },
    data: {
      lastContactAt: new Date(),
      attemptCount: { increment: 1 },
    },
  });

  await upsertIntegrationStatus({
    tenantId: log.projectLead.tenantId,
    provider: "AI",
    status: "CONNECTED",
    touched: true,
  });

  return NextResponse.json({ ok: true });
}
