import { notFound } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { publicAssetUrl } from "@/lib/integrations/storage";
import { AssetsClient } from "./assets-client";

export default async function ProjectAssetsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireSession();

  const project = await prisma.project.findFirst({
    where: {
      id,
      ...(user.tenantId ? { tenantId: user.tenantId } : {}),
    },
  });
  if (!project) notFound();

  const assets = await prisma.projectAsset.findMany({
    where: { projectId: id, tenantId: project.tenantId },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title={`Asset vault · ${project.name}`}
        description="RERA packs, creatives, and approved collateral — stored locally or on S3."
      />
      <AssetsClient
        projectId={project.id}
        initialBrief={{
          reraNumber: project.reraNumber ?? "",
          possessionDate: project.possessionDate ?? "",
          paymentPlan: project.paymentPlan ?? "",
          amenities: project.amenities ?? "",
          highlights: project.highlights ?? "",
        }}
        initialAssets={assets.map((a) => ({
          id: a.id,
          name: a.name,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          visibility: a.visibility,
          category: a.category,
          viewCount: a.viewCount,
          shareCount: a.shareCount,
          url: publicAssetUrl(a.storageKey),
          createdAt: a.createdAt.toISOString(),
        }))}
      />
    </>
  );
}
