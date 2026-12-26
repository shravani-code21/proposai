import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { publicAssetUrl } from "@/lib/integrations/storage";
import { ASSET_CATEGORIES } from "@/lib/project-brief";
import { canAccessAdmin } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireAppSession();

  const project = await prisma.project.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      towers: { include: { _count: { select: { units: true } } } },
    },
  });

  if (!project) notFound();

  const units = await prisma.unit.findMany({
    where: { tower: { projectId: id } },
    select: { status: true },
  });

  const statusCounts = units.reduce<Record<string, number>>((acc, u) => {
    acc[u.status] = (acc[u.status] ?? 0) + 1;
    return acc;
  }, {});

  const [leadCount, bookingCount, visitCount, assets] = await Promise.all([
    prisma.projectLead.count({ where: { projectId: id } }),
    prisma.booking.count({ where: { projectId: id } }),
    prisma.siteVisit.count({ where: { projectId: id } }),
    prisma.projectAsset.findMany({
      where: { tenantId: project.tenantId, projectId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const canManageBrief = canAccessAdmin(user.role) || isManagerOpsRole(user.role);
  const talkingPoints = [
    { label: "RERA number", value: project.reraNumber },
    { label: "Possession", value: project.possessionDate },
    { label: "Payment plan", value: project.paymentPlan },
    { label: "Amenities", value: project.amenities },
    { label: "Highlights", value: project.highlights },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value?.trim()));

  const shareableAssets = assets.filter((a) => a.visibility !== "INTERNAL");
  const internalAssets = assets.filter((a) => a.visibility === "INTERNAL");
  const categoryLabel = (value: string) =>
    ASSET_CATEGORIES.find((c) => c.value === value)?.label ?? "Other";

  const available = statusCounts.AVAILABLE ?? 0;
  const totalUnits = units.length;

  return (
    <>
      <PageHeader
        title={project.name}
        description={[project.city, project.state].filter(Boolean).join(", ") || undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/projects"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              All projects
            </Link>
            {canManageBrief ? (
              <Link
                href={`/admin/projects/${id}/assets`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                Brochures &amp; brief
              </Link>
            ) : null}
            <Link
              href={`/projects/${id}/inventory`}
              className={cn(buttonVariants({ variant: "gold", size: "sm" }))}
            >
              View inventory
            </Link>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: "Total units", value: String(totalUnits) },
          { label: "Available", value: String(available) },
          { label: "Leads", value: String(leadCount) },
          { label: "Bookings", value: String(bookingCount), hint: `${visitCount} visits` },
        ]}
      />

      <PageSection title="Inventory by status">
        <ListPanel className="p-4 sm:p-5">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {Object.entries(statusCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([status, count]) => (
                <p key={status} className="text-[14px] text-muted">
                  <span className="capitalize">
                    {status.replace(/_/g, " ").toLowerCase()}
                  </span>
                  <span className="ml-1.5 font-semibold text-ink">{count}</span>
                </p>
              ))}
            {Object.keys(statusCounts).length === 0 ? (
              <p className="text-sm text-muted">No units seeded yet.</p>
            ) : null}
          </div>
        </ListPanel>
      </PageSection>

      <PageSection title="Towers">
        <ListPanel>
          {project.towers.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">No towers yet.</p>
          ) : (
            project.towers
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((tower, i) => (
                <div
                  key={tower.id}
                  className={`flex items-center justify-between px-4 py-3.5 ${
                    i > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <p className="text-[15px] font-medium text-ink">{tower.name}</p>
                  <p className="text-[13px] text-muted">{tower._count.units} units</p>
                </div>
              ))
          )}
        </ListPanel>
      </PageSection>

      {talkingPoints.length > 0 ? (
        <PageSection title="Project talking points">
          <ListPanel className="p-5 sm:p-6">
            <DetailGrid items={talkingPoints} />
          </ListPanel>
        </PageSection>
      ) : null}

      {assets.length > 0 ? (
        <PageSection title="Brochures & collateral">
          <div className="space-y-4">
            {shareableAssets.length > 0 ? (
              <ListPanel>
                {shareableAssets.map((asset, i) => (
                  <div
                    key={asset.id}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${
                      i > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium text-ink">{asset.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone="neutral">{categoryLabel(asset.category)}</Badge>
                        <Badge tone="success">{asset.visibility}</Badge>
                      </div>
                    </div>
                    <a
                      href={publicAssetUrl(asset.storageKey)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                    >
                      View
                    </a>
                  </div>
                ))}
              </ListPanel>
            ) : null}

            {internalAssets.length > 0 ? (
              <ListPanel>
                {internalAssets.map((asset, i) => (
                  <div
                    key={asset.id}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${
                      i > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium text-ink">{asset.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone="neutral">{categoryLabel(asset.category)}</Badge>
                        <Badge tone="warning">Internal only</Badge>
                      </div>
                    </div>
                    <a
                      href={publicAssetUrl(asset.storageKey)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                    >
                      View
                    </a>
                  </div>
                ))}
              </ListPanel>
            ) : null}
          </div>
        </PageSection>
      ) : null}
    </>
  );
}
