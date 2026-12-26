import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canAccessAdmin } from "@/lib/rbac";
import { deleteAssetObject, publicAssetUrl } from "@/lib/integrations/storage";
import { audit } from "@/lib/workflow";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  category: z
    .enum(["BROCHURE", "FLOOR_PLAN", "PRICE_SHEET", "RERA", "MAP", "OTHER"])
    .optional(),
  visibility: z.enum(["INTERNAL", "CP", "PUBLIC"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canAccessAdmin(authz.user.role)) {
    return forbidden();
  }

  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const existing = await prisma.projectAsset.findFirst({
    where: { id, tenantId: authz.user.tenantId },
  });
  if (!existing) return notFound("Asset not found");

  const updated = await prisma.projectAsset.update({
    where: { id: existing.id },
    data: parsed.data,
  });

  await audit(authz.user, "project_asset", updated.id, "UPDATE", parsed.data);

  return NextResponse.json({
    asset: { ...updated, url: publicAssetUrl(updated.storageKey) },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canAccessAdmin(authz.user.role)) {
    return forbidden();
  }

  const { id } = await context.params;
  const asset = await prisma.projectAsset.findFirst({
    where: { id, tenantId: authz.user.tenantId },
  });
  if (!asset) return notFound("Asset not found");

  await prisma.projectAsset.delete({ where: { id: asset.id } });
  await deleteAssetObject(asset.storageKey);

  await audit(authz.user, "project_asset", asset.id, "DELETE", {
    projectId: asset.projectId,
    name: asset.name,
  });

  return NextResponse.json({ ok: true });
}
