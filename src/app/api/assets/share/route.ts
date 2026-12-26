import { NextResponse } from "next/server";
import { verifyAssetShareToken } from "@/lib/asset-share";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { getAssetObject } from "@/lib/integrations/storage";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "token required" }, { status: 400 });
  }

  const payload = verifyAssetShareToken(token);
  if (!payload) {
    return NextResponse.json(
      { error: "Invalid or expired share link" },
      { status: 401 },
    );
  }

  const asset = await prisma.projectAsset.findUnique({
    where: { id: payload.assetId },
  });
  if (!asset) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.projectAsset.update({
    where: { id: asset.id },
    data: { viewCount: { increment: 1 } },
  });

  if (asset.tenantId) {
    await prisma.auditLog.create({
      data: {
        tenantId: asset.tenantId,
        userId: asset.uploadedById ?? null,
        entityType: "project_asset",
        entityId: asset.id,
        action: "ASSET_OPENED",
        metadata: JSON.stringify({ leadId: payload.leadId ?? null }),
      },
    });

    if (payload.leadId) {
      const lead = await prisma.projectLead.findFirst({
        where: { id: payload.leadId, tenantId: asset.tenantId },
        select: {
          assignedToId: true,
          contact: { select: { fullName: true } },
          project: { select: { name: true } },
        },
      });
      if (lead?.assignedToId) {
        const contactName = lead.contact.fullName;
        await notifyUsers({
          tenantId: asset.tenantId,
          userIds: [lead.assignedToId],
          type: "lead-hot",
          title: "Brochure opened · " + contactName,
          body: contactName + " opened " + asset.name,
          href: "/leads/" + payload.leadId,
          dedupeKey: "asset-open:" + asset.id + ":" + payload.leadId,
        });
      }
    }
  }

  try {
    const bytes = await getAssetObject(asset.storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Disposition": `inline; filename="${asset.name.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing" }, { status: 404 });
  }
}
