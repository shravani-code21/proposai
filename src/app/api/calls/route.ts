import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { analyzeCallHeuristic } from "@/lib/integrations/ai-score";
import { isAllowedAudioFile, putCallRecording } from "@/lib/integrations/recordings";
import { canUpdateLead } from "@/lib/rbac";
import { audit, findLeadForUser } from "@/lib/workflow";

const MAX_RECORDING_BYTES = 50 * 1024 * 1024; // 50 MB

const VALID_PROVIDERS = ["NORMAL", "WHATSAPP", "EXOTEL", "MANUAL", "TEL"] as const;
const VALID_DIRECTIONS = ["OUTBOUND", "INBOUND"] as const;

const jsonSchema = z.object({
  projectLeadId: z.string().min(1),
  provider: z.enum(VALID_PROVIDERS).default("NORMAL"),
  direction: z.enum(VALID_DIRECTIONS).default("OUTBOUND"),
  durationSec: z.number().int().min(0).max(86_400).nullable().optional(),
  outcome: z.string().max(64).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  calledAt: z.string().optional(),
});

/** Save a tracked normal/WhatsApp call with optional recorded or uploaded audio. */
export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canUpdateLead(authz.user.role)) return forbidden();

  const contentType = request.headers.get("content-type") || "";
  let projectLeadId = "";
  let provider: (typeof VALID_PROVIDERS)[number] = "NORMAL";
  let direction: (typeof VALID_DIRECTIONS)[number] = "OUTBOUND";
  let durationSec: number | null = null;
  let outcome: string | null = null;
  let notes: string | null = null;
  let calledAt = new Date();
  let audioFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    if (!form) return badRequest("Invalid form payload");

    projectLeadId = String(form.get("projectLeadId") ?? "").trim();
    const rawProvider = String(form.get("provider") ?? "NORMAL").toUpperCase();
    const rawDirection = String(form.get("direction") ?? "OUTBOUND").toUpperCase();
    provider = (VALID_PROVIDERS as readonly string[]).includes(rawProvider)
      ? (rawProvider as (typeof VALID_PROVIDERS)[number])
      : "NORMAL";
    direction = (VALID_DIRECTIONS as readonly string[]).includes(rawDirection)
      ? (rawDirection as (typeof VALID_DIRECTIONS)[number])
      : "OUTBOUND";

    const rawDuration = form.get("durationSec");
    if (rawDuration != null && String(rawDuration).trim() !== "") {
      const parsed = Math.round(Number(rawDuration));
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 86_400) {
        durationSec = parsed;
      }
    }

    const rawOutcome = String(form.get("outcome") ?? "").trim();
    outcome = rawOutcome ? rawOutcome.slice(0, 64) : null;
    const rawNotes = String(form.get("notes") ?? "").trim();
    notes = rawNotes ? rawNotes.slice(0, 2000) : null;

    const rawCalledAt = String(form.get("calledAt") ?? "").trim();
    if (rawCalledAt) {
      const dt = new Date(rawCalledAt);
      if (!Number.isNaN(dt.getTime())) calledAt = dt;
    }

    const file = form.get("audio");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_RECORDING_BYTES) {
        return badRequest("Recording must be 50 MB or smaller");
      }
      if (!isAllowedAudioFile(file.type || "", file.name || "recording.webm")) {
        return badRequest("Unsupported audio format (use webm, ogg, mp3, m4a, aac, or wav)");
      }
      audioFile = file;
    }
  } else {
    const parsed = jsonSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("Invalid call payload");
    projectLeadId = parsed.data.projectLeadId;
    provider = parsed.data.provider;
    direction = parsed.data.direction;
    durationSec = parsed.data.durationSec ?? null;
    outcome = parsed.data.outcome?.trim() || null;
    notes = parsed.data.notes?.trim() || null;
    if (parsed.data.calledAt) {
      const dt = new Date(parsed.data.calledAt);
      if (!Number.isNaN(dt.getTime())) calledAt = dt;
    }
  }

  if (!projectLeadId) return badRequest("projectLeadId required");

  const lead = await findLeadForUser(authz.user, projectLeadId);
  if (!lead) return notFound("Lead not found");

  const callLog = await prisma.callLog.create({
    data: {
      projectLeadId: lead.id,
      userId: authz.user.id,
      direction,
      provider,
      durationSec,
      outcome: outcome || (audioFile ? "RECORDED" : "CONNECTED"),
      notes,
      calledAt,
    },
  });

  let recordingUrl: string | null = null;
  if (audioFile) {
    const bytes = Buffer.from(await audioFile.arrayBuffer());
    const stored = await putCallRecording({
      tenantId: authz.user.tenantId,
      callLogId: callLog.id,
      fileName: audioFile.name || "recording.webm",
      mimeType: audioFile.type || "audio/webm",
      bytes,
    });
    recordingUrl = stored.url;
    await prisma.callLog.update({
      where: { id: callLog.id },
      data: { recordingUrl },
    });
  }

  const analysis = analyzeCallHeuristic({
    disposition: callLog.outcome,
    notes,
    durationSec,
  });

  await Promise.all([
    prisma.callAiAnalysis.upsert({
      where: { callLogId: callLog.id },
      create: { callLogId: callLog.id, ...analysis },
      update: analysis,
    }),
    prisma.projectLead.update({
      where: { id: lead.id },
      data: {
        lastContactAt: calledAt,
        attemptCount: { increment: 1 },
        ...(outcome ? { lastDisposition: outcome } : {}),
        ...(lead.callStatus === "OPEN" ? { callStatus: "IN_PROGRESS" } : {}),
      },
    }),
    audit(authz.user, "call_log", callLog.id, audioFile ? "RECORDED" : "LOGGED", {
      projectLeadId: lead.id,
      provider,
      direction,
      durationSec,
      hasRecording: Boolean(recordingUrl),
    }),
  ]);

  return NextResponse.json({
    ok: true,
    call: {
      id: callLog.id,
      provider,
      direction,
      durationSec,
      outcome: callLog.outcome,
      recordingUrl,
      calledAt: callLog.calledAt.toISOString(),
    },
  });
}
