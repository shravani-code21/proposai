import { prisma } from "@/lib/db";
import { publicAssetUrl } from "@/lib/integrations/storage";
import {
  ASSET_CATEGORIES,
  FAQ_CATEGORIES,
  type AssetCategory,
  type ProjectAssetItem,
  type ProjectBriefData,
  type ProjectConfigSummary,
  type ProjectFaqItem,
} from "@/lib/project-brief-types";

export {
  ASSET_CATEGORIES,
  FAQ_CATEGORIES,
  type AssetCategory,
  type ProjectAssetItem,
  type ProjectBriefData,
  type ProjectConfigSummary,
  type ProjectFaqItem,
};

export async function getProjectBriefData(
  tenantId: string,
  projectId: string,
): Promise<ProjectBriefData | null> {
  const [project, assets, faqs] = await Promise.all([
    prisma.project.findFirst({
      where: { id: projectId, tenantId },
      include: {
        towers: {
          orderBy: { sortOrder: "asc" },
          include: {
            units: {
              select: {
                unitType: true,
                carpetArea: true,
                basePrice: true,
                facing: true,
                status: true,
              },
            },
          },
        },
      },
    }),
    prisma.projectAsset.findMany({
      where: { tenantId, projectId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.projectFaq.findMany({
      where: { tenantId, projectId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      take: 100,
      select: { id: true, question: true, answer: true, category: true },
    }),
  ]);

  if (!project) return null;

  const allUnits = project.towers.flatMap((t) => t.units);
  const allPrices = allUnits
    .map((u) => u.basePrice)
    .filter((p): p is number => p != null && p > 0);

  const configMap = new Map<
    string,
    {
      total: number;
      available: number;
      areas: number[];
      prices: number[];
      facings: Set<string>;
    }
  >();

  for (const unit of allUnits) {
    const key = unit.unitType?.trim() || "Standard";
    const entry = configMap.get(key) ?? {
      total: 0,
      available: 0,
      areas: [],
      prices: [],
      facings: new Set<string>(),
    };
    entry.total += 1;
    if (unit.status === "AVAILABLE") entry.available += 1;
    if (unit.carpetArea && unit.carpetArea > 0) entry.areas.push(unit.carpetArea);
    if (unit.basePrice && unit.basePrice > 0) entry.prices.push(unit.basePrice);
    if (unit.facing) entry.facings.add(unit.facing);
    configMap.set(key, entry);
  }

  const configs: ProjectConfigSummary[] = [...configMap.entries()].map(
    ([unitType, stats]) => ({
      unitType,
      total: stats.total,
      available: stats.available,
      minArea: stats.areas.length ? Math.min(...stats.areas) : null,
      maxArea: stats.areas.length ? Math.max(...stats.areas) : null,
      minPrice: stats.prices.length ? Math.min(...stats.prices) : null,
      maxPrice: stats.prices.length ? Math.max(...stats.prices) : null,
      facings: [...stats.facings],
    }),
  );

  return {
    id: project.id,
    name: project.name,
    projectType: project.projectType,
    status: project.status,
    location: [project.address, project.city, project.state]
      .filter(Boolean)
      .join(", "),
    reraNumber: project.reraNumber,
    possessionDate: project.possessionDate,
    amenities: project.amenities,
    highlights: project.highlights,
    paymentPlan: project.paymentPlan,
    towers: project.towers.map((t) => ({
      id: t.id,
      name: t.name,
      floors: t.floors,
      unitCount: t.units.length,
    })),
    totalUnits: allUnits.length,
    availableUnits: allUnits.filter((u) => u.status === "AVAILABLE").length,
    minPrice: allPrices.length ? Math.min(...allPrices) : null,
    maxPrice: allPrices.length ? Math.max(...allPrices) : null,
    configs,
    assets: assets.map((a) => ({
      id: a.id,
      name: a.name,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      url: publicAssetUrl(a.storageKey),
      visibility: a.visibility,
      category: a.category,
      shareCount: a.shareCount,
      viewCount: a.viewCount,
    })),
    faqs,
  };
}
