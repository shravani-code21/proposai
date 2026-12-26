import { NextResponse } from "next/server";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canAccessAdmin } from "@/lib/rbac";
import { putAssetObject, publicAssetUrl } from "@/lib/integrations/storage";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { audit } from "@/lib/workflow";

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();

  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId");
  if (!projectId) return badRequest("projectId required");

  const visibility =
    authz.user.role === "BUYER"
      ? "PUBLIC"
      : authz.user.role === "EXTERNAL_CP" || authz.user.role === "CP_MANAGER"
        ? { in: ["CP", "PUBLIC"] }
        : undefined;

  const assets = await prisma.projectAsset.findMany({
    where: {
      tenantId: authz.user.tenantId,
      projectId,
      ...(visibility ? { visibility } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    assets: assets.map((a) => ({
      ...a,
      url: publicAssetUrl(a.storageKey),
    })),
  });
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canAccessAdmin(authz.user.role)) return forbidden();

  const form = await request.formData();
  const file = form.get("file");
  const projectId = String(form.get("projectId") ?? "");
  const visibility = String(form.get("visibility") ?? "INTERNAL");
  const rawCategory = String(form.get("category") ?? "BROCHURE");
  const VALID_CATEGORIES = ["BROCHURE", "FLOOR_PLAN", "PRICE_SHEET", "RERA", "MAP", "OTHER"] as const;
  const category = VALID_CATEGORIES.includes(rawCategory as (typeof VALID_CATEGORIES)[number])
    ? rawCategory
    : "BROCHURE";
  if (!(file instanceof File) || !projectId) {
    return badRequest("file and projectId required");
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId: authz.user.tenantId },
  });
  if (!project) return notFound("Project not found");

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > 25 * 1024 * 1024) return badRequest("Max 25MB");

  const stored = await putAssetObject({
    tenantId: authz.user.tenantId,
    projectId,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    bytes,
  });

  const asset = await prisma.projectAsset.create({
    data: {
      tenantId: authz.user.tenantId,
      projectId,
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: bytes.length,
      storageKey: stored.storageKey,
      category,
      visibility: ["INTERNAL", "CP", "PUBLIC"].includes(visibility)
        ? visibility
        : "INTERNAL",
      uploadedById: authz.user.id,
    },
  });

  await upsertIntegrationStatus({
    tenantId: authz.user.tenantId,
    provider: "STORAGE",
    status: "CONNECTED",
    touched: true,
  });

  await audit(authz.user, "project_asset", asset.id, "UPLOAD", {
    projectId,
    name: asset.name,
    visibility: asset.visibility,
  });

  return NextResponse.json({
    asset: { ...asset, url: publicAssetUrl(asset.storageKey) },
  });
}
