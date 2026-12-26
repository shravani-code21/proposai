import { PageHeader } from "@/components/patterns/page-header";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { publicAssetUrl } from "@/lib/integrations/storage";

export default async function CpCollateralPage() {
  const user = await requireSession();
  const tenantFilter = user.tenantId ? { tenantId: user.tenantId } : {};

  const assets = await prisma.projectAsset.findMany({
    where: {
      ...tenantFilter,
      visibility: { in: ["CP", "PUBLIC"] },
    },
    include: { project: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <>
      <PageHeader
        title="Collateral"
        description="Approved marketing kits published for channel partners."
      />
      <PageSection title="Download kits">
        {assets.length === 0 ? (
          <EmptyState
            title="No kits published yet"
            description="Ask your admin to upload assets with CP or Public visibility."
          />
        ) : (
          <ListPanel>
            {assets.map((asset, i) => (
              <a
                key={asset.id}
                href={publicAssetUrl(asset.storageKey)}
                target="_blank"
                rel="noreferrer"
                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-bg/80 ${
                  i > 0 ? "border-t border-border" : ""
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-ink">{asset.name}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{asset.project.name}</p>
                </div>
                <Badge tone="accent">{asset.visibility}</Badge>
              </a>
            ))}
          </ListPanel>
        )}
      </PageSection>
    </>
  );
}
