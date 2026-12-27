import { NextResponse } from "next/server";
import { z } from "zod";
import { signAssetShareToken } from "@/lib/asset-share";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canUpdateLead, canViewUnmaskedPhone } from "@/lib/rbac";
import {
  sendWhatsAppDocument,
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "@/lib/integrations/whatsapp";
import { getAssetObject } from "@/lib/integrations/storage";
import { putWaMedia } from "@/lib/integrations/wa-media";
import { getWaEffectiveState, sendWaQrMessage } from "@/lib/integrations/wa-qr";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { webhookPublicBase, whatsappConfigured } from "@/lib/integrations/env";
import { audit, findLeadForUser } from "@/lib/workflow";

const schema = z.object({
  toPhone: z.string().min(4).optional(),
  mode: z.enum(["template", "text", "project_share"]).default("template"),
  template: z.string().optional(),
  body: z.string().optional(),
  bodyParams: z.array(z.string()).optional(),
  projectId: z.string().optional(),
  projectLeadId: z.string().optional(),
  assetIds: z.array(z.string()).optional(),
  includeProjectSummary: z.boolean().optional(),
  customNote: z.string().max(1000).optional(),
});

function formatWaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

function formatLakhs(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  return `₹${Math.round(amount / 100000)} L`;
}

async function recordLeadWhatsAppShare(input: {
  tenantId: string;
  projectLeadId: string | undefined;
  userId: string;
  notes: string;
}) {
  if (!input.projectLeadId) return;
  const lead = await prisma.projectLead.findFirst({
    where: { id: input.projectLeadId, tenantId: input.tenantId },
    select: { id: true },
  });
  if (!lead) return;

  await prisma.$transaction([
    prisma.callLog.create({
      data: {
        projectLeadId: lead.id,
        userId: input.userId,
        direction: "OUTBOUND",
        provider: "WHATSAPP",
        outcome: "WHATSAPP_SHARED",
        notes: input.notes.slice(0, 1000),
      },
    }),
    prisma.projectLead.update({
      where: { id: lead.id },
      data: { lastContactAt: new Date() },
    }),
  ]);
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (!canUpdateLead(authz.user.role)) {
    return forbidden();
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  let targetPhone = parsed.data.toPhone?.trim() || "";
  if (parsed.data.projectLeadId) {
    const lead = await findLeadForUser(authz.user, parsed.data.projectLeadId);
    if (!lead) return forbidden("Lead not accessible");
    if (!targetPhone || targetPhone.includes("*")) {
      targetPhone = lead.contact.phone;
    }
  }
  if (!targetPhone || targetPhone.replace(/\D/g, "").length < 8) {
    return badRequest("Valid phone number or projectLeadId is required");
  }

  let messageText = parsed.data.body || "";
  let summaryText = "";
  let sharedAssets: { id: string; name: string; shareUrl: string }[] = [];

  if (parsed.data.mode === "project_share") {
    const summaryLines: string[] = [];
    if (parsed.data.customNote?.trim()) {
      summaryLines.push(parsed.data.customNote.trim());
    }

    if (parsed.data.projectId && parsed.data.includeProjectSummary !== false) {
      const project = await prisma.project.findFirst({
        where: { id: parsed.data.projectId, tenantId: authz.user.tenantId },
        include: {
          towers: {
            include: {
              units: { select: { unitType: true, basePrice: true, carpetArea: true, status: true } },
            },
          },
        },
      });
      if (project) {
        const location = [project.address, project.city, project.state].filter(Boolean).join(", ");
        summaryLines.push(`*${project.name}* (${project.projectType.toLowerCase()})`);
        if (location) summaryLines.push(`Location: ${location}`);

        const allUnits = project.towers.flatMap((t) => t.units);
        const prices = allUnits.map((u) => u.basePrice).filter((p): p is number => p != null && p > 0);
        const types = [...new Set(allUnits.map((u) => u.unitType).filter(Boolean))];
        if (types.length) summaryLines.push(`Configurations: ${types.join(", ")}`);
        if (prices.length) {
          const minP = Math.min(...prices);
          const maxP = Math.max(...prices);
          summaryLines.push(
            minP === maxP
              ? `Starting from: ${formatLakhs(minP)}`
              : `Price range: ${formatLakhs(minP)} – ${formatLakhs(maxP)}`,
          );
        }
      }
    }

    summaryText = summaryLines.join("\n").trim();

    if (parsed.data.assetIds?.length) {
      const assets = await prisma.projectAsset.findMany({
        where: {
          id: { in: parsed.data.assetIds },
          tenantId: authz.user.tenantId,
          visibility: { in: ["PUBLIC", "CP"] },
          ...(parsed.data.projectId ? { projectId: parsed.data.projectId } : {}),
        },
        select: { id: true, name: true },
      });

      const base = webhookPublicBase() || new URL(request.url).origin;
      sharedAssets = assets.map((asset) => {
        const token = signAssetShareToken({
          assetId: asset.id,
          leadId: parsed.data.projectLeadId ?? null,
        });
        return {
          id: asset.id,
          name: asset.name,
          shareUrl: `${base}/api/assets/share?token=${encodeURIComponent(token)}`,
        };
      });

      if (sharedAssets.length) {
        await prisma.projectAsset.updateMany({
          where: { id: { in: sharedAssets.map((a) => a.id) } },
          data: { shareCount: { increment: 1 } },
        });
      }
    }

    const waLines = [...summaryLines];
    if (sharedAssets.length) {
      waLines.push("", "*Documents & Brochures:*");
      for (const asset of sharedAssets) {
        waLines.push(`• ${asset.name}: ${asset.shareUrl}`);
      }
    }

    messageText = waLines.join("\n").trim();
    if (!messageText) {
      return badRequest("Select at least project details, a document, or enter a message.");
    }
  }

  const waPhone = formatWaPhone(targetPhone);
  const canSeePhone = canViewUnmaskedPhone(authz.user.role);
  const waUrl = canSeePhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(messageText)}`
    : undefined;

  // Prefer the single tenant QR-linked (or Demo) WhatsApp session so PDFs,
  // brochures, and messages all leave from the same number and appear inside `/whatsapp`.
  const qrState = await getWaEffectiveState(authz.user.tenantId);
  if (qrState.status === "connected") {
    const isDemo = Boolean(qrState.isDemo);
    let qrOk = true;
    let qrError: string | null = null;
    let lastExternalId: string | null = null;

    if (parsed.data.mode === "project_share") {
      if (summaryText) {
        const txtRes = isDemo
          ? { ok: true as const, externalId: `wademo:${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
          : await sendWaQrMessage({
              tenantId: authz.user.tenantId,
              toPhone: targetPhone,
              body: summaryText,
            });
        if (!txtRes.ok) {
          qrOk = false;
          qrError = txtRes.error;
        } else {
          lastExternalId = txtRes.externalId;
          if (parsed.data.projectLeadId) {
            await prisma.whatsAppMessage.create({
              data: {
                tenantId: authz.user.tenantId,
                projectLeadId: parsed.data.projectLeadId,
                direction: "OUTBOUND",
                type: "TEXT",
                body: summaryText,
                senderUserId: authz.user.id,
                externalId: txtRes.externalId,
                status: isDemo ? "DELIVERED" : "SENT",
                readByAgentAt: new Date(),
              },
            });
          }
        }
      }

      if (qrOk && parsed.data.assetIds?.length) {
        const qrAssets = await prisma.projectAsset.findMany({
          where: {
            id: { in: parsed.data.assetIds },
            tenantId: authz.user.tenantId,
            visibility: { in: ["PUBLIC", "CP"] },
            ...(parsed.data.projectId ? { projectId: parsed.data.projectId } : {}),
          },
          select: { id: true, name: true, mimeType: true, storageKey: true },
        });

        for (const asset of qrAssets) {
          const bytes = await getAssetObject(asset.storageKey).catch(() => null);
          if (!bytes) continue;
          const mime = asset.mimeType || "application/pdf";
          const kind = mime.startsWith("image/")
            ? ("IMAGE" as const)
            : mime.startsWith("video/")
              ? ("VIDEO" as const)
              : mime.startsWith("audio/")
                ? ("AUDIO" as const)
                : ("DOCUMENT" as const);

          const docRes = isDemo
            ? { ok: true as const, externalId: `wademo:${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
            : await sendWaQrMessage({
                tenantId: authz.user.tenantId,
                toPhone: targetPhone,
                body: asset.name,
                file: { bytes, mimeType: mime, fileName: asset.name, kind },
              });
          if (!docRes.ok) {
            qrOk = false;
            qrError = docRes.error;
            break;
          }
          lastExternalId = docRes.externalId;
          if (parsed.data.projectLeadId) {
            const stored = await putWaMedia({
              tenantId: authz.user.tenantId,
              fileName: asset.name,
              mimeType: mime,
              bytes,
            });
            await prisma.whatsAppMessage.create({
              data: {
                tenantId: authz.user.tenantId,
                projectLeadId: parsed.data.projectLeadId,
                direction: "OUTBOUND",
                type: kind,
                body: asset.name,
                mediaUrl: stored.url,
                mediaName: asset.name,
                mimeType: stored.mimeType,
                senderUserId: authz.user.id,
                externalId: docRes.externalId,
                status: isDemo ? "DELIVERED" : "SENT",
                readByAgentAt: new Date(),
              },
            });
          }
        }
      }

      if (qrOk) {
        await recordLeadWhatsAppShare({
          tenantId: authz.user.tenantId,
          projectLeadId: parsed.data.projectLeadId,
          userId: authz.user.id,
          notes: messageText,
        });
      }
    } else {
      const txtRes = isDemo
        ? { ok: true as const, externalId: `wademo:${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
        : await sendWaQrMessage({
            tenantId: authz.user.tenantId,
            toPhone: targetPhone,
            body: messageText,
          });
      if (!txtRes.ok) {
        qrOk = false;
        qrError = txtRes.error;
      } else {
        lastExternalId = txtRes.externalId;
        if (parsed.data.projectLeadId) {
          await prisma.whatsAppMessage.create({
            data: {
              tenantId: authz.user.tenantId,
              projectLeadId: parsed.data.projectLeadId,
              direction: "OUTBOUND",
              type: "TEXT",
              body: messageText,
              senderUserId: authz.user.id,
              externalId: txtRes.externalId,
              status: isDemo ? "DELIVERED" : "SENT",
              readByAgentAt: new Date(),
            },
          });
        }
      }
    }

    if (!isDemo) {
      await upsertIntegrationStatus({
        tenantId: authz.user.tenantId,
        provider: "WHATSAPP",
        status: qrOk ? "CONNECTED" : "ERROR",
        lastError: qrOk ? null : qrError,
        touched: qrOk,
      });
    }

    if (!qrOk) {
      return NextResponse.json(
        { error: qrError || "Could not send via linked WhatsApp QR", ...(waUrl ? { waUrl } : {}), messageText },
        { status: 502 },
      );
    }

    await audit(authz.user, "whatsapp", parsed.data.projectLeadId ?? waPhone, isDemo ? "SEND_DEMO" : "SEND_QR", {
      projectId: parsed.data.projectId ?? null,
      assetCount: sharedAssets.length,
    });

    return NextResponse.json({
      ok: true,
      mode: "qr",
      isDemo,
      messageId: lastExternalId,
      messageText,
    });
  }

  if (!whatsappConfigured()) {
    if (!canSeePhone) {
      return badRequest(
        "Link your WhatsApp number via Admin → WhatsApp link (QR) to send masked messages & PDFs.",
      );
    }
    if (parsed.data.mode === "project_share") {
      await recordLeadWhatsAppShare({
        tenantId: authz.user.tenantId,
        projectLeadId: parsed.data.projectLeadId,
        userId: authz.user.id,
        notes: messageText,
      });
    }

    await audit(authz.user, "whatsapp", parsed.data.projectLeadId ?? waPhone, "SHARE_FALLBACK", {
      projectId: parsed.data.projectId ?? null,
      assetCount: sharedAssets.length,
    });
    return NextResponse.json({
      ok: true,
      mode: "wa_me",
      waUrl,
      messageText,
    });
  }

  let result: { ok: true; messageId?: string } | { ok: false; error: string } = { ok: true };

  if (parsed.data.mode === "project_share") {
    if (summaryText) {
      result = await sendWhatsAppText({
        toPhone: targetPhone,
        body: summaryText,
      });
    }

    if (result.ok) {
      for (const asset of sharedAssets) {
        const docRes = await sendWhatsAppDocument({
          toPhone: targetPhone,
          documentUrl: asset.shareUrl,
          filename: asset.name,
          caption: asset.name,
        });
        if (!docRes.ok) {
          result = docRes;
          break;
        }
        if (!("messageId" in result) || !result.messageId) {
          result = docRes;
        }
      }
    }
  } else if (parsed.data.mode === "text") {
    result = await sendWhatsAppText({
      toPhone: targetPhone,
      body: messageText,
    });
  } else {
    result = await sendWhatsAppTemplate({
      toPhone: targetPhone,
      template: parsed.data.template || "propos_alert",
      bodyParams: parsed.data.bodyParams,
    });
  }

  await upsertIntegrationStatus({
    tenantId: authz.user.tenantId,
    provider: "WHATSAPP",
    status: result.ok ? "CONNECTED" : "ERROR",
    lastError: result.ok ? null : result.error,
    touched: result.ok,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, ...(waUrl ? { waUrl } : {}), messageText },
      { status: 502 },
    );
  }

  if (parsed.data.mode === "project_share") {
    await recordLeadWhatsAppShare({
      tenantId: authz.user.tenantId,
      projectLeadId: parsed.data.projectLeadId,
      userId: authz.user.id,
      notes: messageText,
    });
  }

  await audit(authz.user, "whatsapp", parsed.data.projectLeadId ?? waPhone, "SEND", {
    projectId: parsed.data.projectId ?? null,
    assetCount: sharedAssets.length,
  });

  return NextResponse.json({
    ...result,
    mode: "api",
    ...(waUrl ? { waUrl } : {}),
    messageText,
  });
}
