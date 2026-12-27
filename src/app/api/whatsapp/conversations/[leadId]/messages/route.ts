import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { getAssetObject } from "@/lib/integrations/storage";
import { putWaMedia } from "@/lib/integrations/wa-media";
import { getWaEffectiveState, sendWaQrMessage } from "@/lib/integrations/wa-qr";
import { canUpdateLead, isManagerRole } from "@/lib/rbac";

const MAX_SEND_BYTES = 25 * 1024 * 1024;

const jsonSendSchema = z.object({
  body: z.string().max(4000).optional(),
  assetId: z.string().optional(),
});

async function assertLeadAccess(user: { id: string; role: string; tenantId: string | null }, leadId: string) {
  if (!user.tenantId) return null;
  const lead = await prisma.projectLead.findFirst({
    where: { id: leadId, tenantId: user.tenantId },
    include: {
      contact: { select: { fullName: true, phone: true } },
      project: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, fullName: true } },
    },
  });
  if (!lead) return null;
  if (!isManagerRole(user.role) && lead.assignedToId !== user.id) {
    return "FORBIDDEN" as const;
  }
  return lead;
}

function classifyMediaKind(mime: string): "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" {
  const m = mime.toLowerCase();
  if (m.startsWith("image/")) return "IMAGE";
  if (m.startsWith("audio/")) return "AUDIO";
  if (m.startsWith("video/")) return "VIDEO";
  return "DOCUMENT";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ leadId: string }> },
) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;

  const { leadId } = await context.params;
  const access = await assertLeadAccess(authz.user, leadId);
  if (!access) return notFound("Conversation not found");
  if (access === "FORBIDDEN") return forbidden("You can only view your assigned customers");

  const messages = await prisma.whatsAppMessage.findMany({
    where: {
      tenantId: authz.user.tenantId!,
      projectLeadId: leadId,
    },
    orderBy: { createdAt: "asc" },
    take: 300,
    include: {
      sender: { select: { id: true, fullName: true } },
    },
  });

  const assets = await prisma.projectAsset.findMany({
    where: {
      tenantId: authz.user.tenantId!,
      projectId: access.projectId,
      visibility: { in: ["PUBLIC", "CP", "INTERNAL"] },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, name: true, category: true, mimeType: true, sizeBytes: true },
  });

  return NextResponse.json({
    lead: {
      leadId: access.id,
      contactName: access.contact.fullName,
      projectId: access.projectId,
      projectName: access.project.name,
      stage: access.stage,
      assignedToId: access.assignedTo?.id ?? null,
      assignedToName: access.assignedTo?.fullName ?? null,
    },
    connectionStatus: (await getWaEffectiveState(authz.user.tenantId!)).status,
    isDemo: Boolean((await getWaEffectiveState(authz.user.tenantId!)).isDemo),
    assets,
    messages: messages.map((m) => ({
      id: m.id,
      direction: m.direction,
      type: m.type,
      body: m.body,
      mediaUrl: m.mediaUrl,
      mediaName: m.mediaName,
      mimeType: m.mimeType,
      status: m.status,
      senderName: m.sender?.fullName ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ leadId: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canUpdateLead(authz.user.role)) return forbidden();

  const { leadId } = await context.params;
  const access = await assertLeadAccess(authz.user, leadId);
  if (!access) return notFound("Conversation not found");
  if (access === "FORBIDDEN") return forbidden("You can only message your assigned customers");

  const contentType = request.headers.get("content-type") || "";
  let bodyText: string | null = null;
  let assetId: string | null = null;
  let uploadedFile: { bytes: Buffer; mimeType: string; fileName: string; kind: "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" } | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    if (!form) return badRequest("Invalid form data");
    const rawBody = String(form.get("body") ?? "").trim();
    bodyText = rawBody ? rawBody.slice(0, 4000) : null;
    const rawAssetId = String(form.get("assetId") ?? "").trim();
    if (rawAssetId) assetId = rawAssetId;
    const file = form.get("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_SEND_BYTES) return badRequest("Max attachment size is 25 MB");
      const bytes = Buffer.from(await file.arrayBuffer());
      const mimeType = file.type || "application/octet-stream";
      uploadedFile = {
        bytes,
        mimeType,
        fileName: file.name || "attachment",
        kind: classifyMediaKind(mimeType),
      };
    }
  } else {
    const parsed = jsonSendSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("Invalid message payload");
    bodyText = parsed.data.body?.trim() || null;
    assetId = parsed.data.assetId?.trim() || null;
  }

  if (!uploadedFile && assetId) {
    const asset = await prisma.projectAsset.findFirst({
      where: {
        id: assetId,
        tenantId: authz.user.tenantId,
      },
      select: { id: true, name: true, mimeType: true, storageKey: true },
    });
    if (!asset) return notFound("Project asset not found");
    const bytes = await getAssetObject(asset.storageKey);
    uploadedFile = {
      bytes,
      mimeType: asset.mimeType || "application/pdf",
      fileName: asset.name,
      kind: classifyMediaKind(asset.mimeType || "application/pdf"),
    };
    await prisma.projectAsset.update({
      where: { id: asset.id },
      data: { shareCount: { increment: 1 } },
    });
  }

  if (!bodyText && !uploadedFile) {
    return badRequest("Enter a message or attach a file");
  }

  let mediaUrl: string | null = null;
  if (uploadedFile) {
    const stored = await putWaMedia({
      tenantId: authz.user.tenantId,
      fileName: uploadedFile.fileName,
      mimeType: uploadedFile.mimeType,
      bytes: uploadedFile.bytes,
    });
    mediaUrl = stored.url;
  }

  const effectiveState = await getWaEffectiveState(authz.user.tenantId);
  const demoActive = Boolean(effectiveState.isDemo && effectiveState.status === "connected");

  const sendResult = demoActive
    ? { ok: true as const, externalId: `wademo:${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
    : await sendWaQrMessage({
        tenantId: authz.user.tenantId,
        toPhone: access.contact.phone,
        body: bodyText,
        file: uploadedFile ?? undefined,
      });

  const savedStatus = sendResult.ok
    ? demoActive
      ? "DELIVERED"
      : "SENT"
    : sendResult.error === "wa_qr_not_connected"
      ? "QUEUED"
      : "FAILED";

  const saved = await prisma.whatsAppMessage.create({
    data: {
      tenantId: authz.user.tenantId,
      projectLeadId: access.id,
      direction: "OUTBOUND",
      type: uploadedFile ? uploadedFile.kind : "TEXT",
      body: bodyText,
      mediaUrl,
      mediaName: uploadedFile?.fileName ?? null,
      mimeType: uploadedFile?.mimeType ?? null,
      senderUserId: authz.user.id,
      externalId: sendResult.ok ? sendResult.externalId : null,
      status: savedStatus,
      readByAgentAt: new Date(),
    },
    include: {
      sender: { select: { id: true, fullName: true } },
    },
  });

  await prisma.projectLead.update({
    where: { id: access.id },
    data: { lastContactAt: saved.createdAt },
  });

  return NextResponse.json({
    ok: true,
    deliveredToWa: sendResult.ok,
    warning:
      !sendResult.ok && sendResult.error === "wa_qr_not_connected"
        ? "Saved locally — link WhatsApp QR in Admin to send live."
        : !sendResult.ok
          ? sendResult.error
          : null,
    message: {
      id: saved.id,
      direction: saved.direction,
      type: saved.type,
      body: saved.body,
      mediaUrl: saved.mediaUrl,
      mediaName: saved.mediaName,
      mimeType: saved.mimeType,
      status: saved.status,
      senderName: saved.sender?.fullName ?? null,
      createdAt: saved.createdAt.toISOString(),
    },
  });
}
