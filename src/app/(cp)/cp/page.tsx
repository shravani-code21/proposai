import Link from "next/link";
import { format, startOfDay, subDays } from "date-fns";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { CpHomeCharts } from "./cp-charts";

function labelize(value: string) {
  return value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export default async function CpHomePage() {
  const user = await requireSession();
  const cp = await prisma.channelPartner.findFirst({
    where: { userId: user.id },
    include: { _count: { select: { cpLeadLocks: true } } },
  });

  const lockRows = cp
    ? await prisma.cpLeadLock.findMany({
        where: { channelPartnerId: cp.id },
        include: { projectLead: { include: { project: true } } },
        orderBy: { lockedAt: "desc" },
      })
    : [];

  const now = new Date();
  const activeLocks = lockRows.filter((lock) => !lock.expiresAt || lock.expiresAt > now);
  const expiredLocks = lockRows.length - activeLocks.length;

  const stageMap = new Map<string, number>();
  const projectMap = new Map<string, number>();
  for (const lock of activeLocks) {
    stageMap.set(lock.projectLead.stage, (stageMap.get(lock.projectLead.stage) ?? 0) + 1);
    const name = lock.projectLead.project.name;
    projectMap.set(name, (projectMap.get(name) ?? 0) + 1);
  }

  const today = startOfDay(new Date());
  const lockTrend = Array.from({ length: 14 }, (_, i) => {
    const date = subDays(today, 13 - i);
    const key = format(date, "yyyy-MM-dd");
    return {
      name: format(date, "dd MMM"),
      locks: lockRows.filter((lock) => format(lock.lockedAt, "yyyy-MM-dd") === key).length,
    };
  });

  return (
    <>
      <PageHeader
        title={cp?.firmName ?? "Partner home"}
        description="Your locked leads, commissions, and collateral in one place."
        actions={
          <Link href="/cp/leads">
            <Button variant="accent" size="sm">
              My leads
            </Button>
          </Link>
        }
      />
      <StatStrip
        items={[
          { label: "Active locks", value: String(activeLocks.length) },
          {
            label: "Commission rate",
            value: cp?.commissionRate != null ? `${cp.commissionRate}%` : "—",
          },
          { label: "RERA ID", value: cp?.reraId ?? "—" },
          { label: "Status", value: cp?.isActive ? "Active" : "Inactive" },
        ]}
      />
      <CpHomeCharts
        stages={[...stageMap.entries()].map(([name, value]) => ({ name: labelize(name), value }))}
        lockMix={[
          { name: "Active", value: activeLocks.length },
          { name: "Expired", value: expiredLocks },
        ]}
        byProject={[...projectMap.entries()].map(([name, locks]) => ({ name, locks }))}
        lockTrend={lockTrend}
      />
      <PageSection title="How referrals work">
        <ListPanel className="p-5">
          <p className="text-[14px] leading-relaxed text-muted">
            Refer buyers to earn{" "}
            <span className="font-medium text-ink">
              {cp?.commissionRate != null ? `${cp.commissionRate}%` : "standard"}
            </span>{" "}
            on agreement value. Locked leads are exclusive for 14 days (
            {formatCurrency(50_00_000, { compact: true })} avg ticket).
          </p>
        </ListPanel>
      </PageSection>
    </>
  );
}
