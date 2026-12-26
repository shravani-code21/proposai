import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { requireSession } from "@/lib/session-user";
import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/duplicate-leads";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";
import { formatTalkTime } from "@/lib/format";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TeamCallingCharts } from "./team-calling-charts";

function getSevenDaysAgo() {
  return new Date(Date.now() - 7 * 86400000);
}

export default async function TeamCallingPage() {
  const user = await requireSession();
  if (!isManagerOpsRole(user.role)) redirect("/admin");

  const tenantId = user.tenantId ?? undefined;
  const today = startOfDay();
  const todayEnd = endOfDay();

  const callers = await prisma.user.findMany({
    where: {
      ...(tenantId ? { tenantId } : {}),
      role: "TELECALLER",
      isActive: true,
    },
    orderBy: { fullName: "asc" },
  });

  const callerIds = callers.map((c) => c.id);

  const [
    assignedCounts,
    openCounts,
    possibleBuyers,
    callsToday,
    callLogs,
    todaySheets,
    assignedLeadsToday,
    closedItemsToday,
    carryoverItems,
  ] = await Promise.all([
    prisma.projectLead.groupBy({
      by: ["assignedToId"],
      where: {
        ...(tenantId ? { tenantId } : {}),
        assignedToId: { in: callerIds },
      },
      _count: { _all: true },
    }),
    prisma.projectLead.groupBy({
      by: ["assignedToId"],
      where: {
        ...(tenantId ? { tenantId } : {}),
        assignedToId: { in: callerIds },
        callStatus: { in: ["OPEN", "IN_PROGRESS"] },
      },
      _count: { _all: true },
    }),
    prisma.projectLead.groupBy({
      by: ["assignedToId"],
      where: {
        ...(tenantId ? { tenantId } : {}),
        assignedToId: { in: callerIds },
        intentTag: "POSSIBLE_BUYER",
      },
      _count: { _all: true },
    }),
    prisma.callLog.groupBy({
      by: ["userId"],
      where: {
        userId: { in: callerIds },
        calledAt: { gte: today },
      },
      _count: { _all: true },
    }),
    prisma.callLog.findMany({
      where: {
        userId: { in: callerIds },
        calledAt: { gte: getSevenDaysAgo() },
      },
      select: {
        userId: true,
        outcome: true,
        durationSec: true,
        provider: true,
        recordingUrl: true,
      },
    }),
    prisma.callSheet.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        assignedToId: { in: callerIds },
        allottedDate: { gte: today, lte: todayEnd },
      },
      select: {
        assignedToId: true,
        _count: { select: { items: true } },
      },
    }),
    prisma.projectLead.groupBy({
      by: ["assignedToId"],
      where: {
        ...(tenantId ? { tenantId } : {}),
        assignedToId: { in: callerIds },
        assignedAt: { gte: today },
      },
      _count: { _all: true },
    }),
    prisma.callSheetItem.findMany({
      where: {
        completedAt: { gte: today },
        callSheet: {
          ...(tenantId ? { tenantId } : {}),
          assignedToId: { in: callerIds },
        },
      },
      select: {
        callSheet: { select: { assignedToId: true } },
      },
    }),
    prisma.callSheetItem.findMany({
      where: {
        status: { in: ["PENDING", "OPEN"] },
        callSheet: {
          ...(tenantId ? { tenantId } : {}),
          assignedToId: { in: callerIds },
          status: "ACTIVE",
          allottedDate: { lt: today },
        },
      },
      select: {
        callSheet: { select: { assignedToId: true } },
      },
    }),
  ]);

  const assignedMap = Object.fromEntries(
    assignedCounts.map((r) => [r.assignedToId!, r._count._all]),
  );
  const openMap = Object.fromEntries(openCounts.map((r) => [r.assignedToId!, r._count._all]));
  const buyerMap = Object.fromEntries(
    possibleBuyers.map((r) => [r.assignedToId!, r._count._all]),
  );
  const todayMap = Object.fromEntries(callsToday.map((r) => [r.userId, r._count._all]));

  const assignedTodayMap: Record<string, number> = {};
  for (const s of todaySheets) {
    if (!s.assignedToId) continue;
    assignedTodayMap[s.assignedToId] =
      (assignedTodayMap[s.assignedToId] ?? 0) + s._count.items;
  }
  for (const l of assignedLeadsToday) {
    if (!l.assignedToId) continue;
    assignedTodayMap[l.assignedToId] =
      (assignedTodayMap[l.assignedToId] ?? 0) + l._count._all;
  }

  const closedTodayMap: Record<string, number> = {};
  for (const item of closedItemsToday) {
    const cid = item.callSheet.assignedToId;
    if (!cid) continue;
    closedTodayMap[cid] = (closedTodayMap[cid] ?? 0) + 1;
  }

  const carryoverMap: Record<string, number> = {};
  for (const item of carryoverItems) {
    const cid = item.callSheet.assignedToId;
    if (!cid) continue;
    carryoverMap[cid] = (carryoverMap[cid] ?? 0) + 1;
  }

  const weekStats = callerIds.map((id) => {
    const logs = callLogs.filter((l) => l.userId === id);
    const connects = logs.filter((l) =>
      ["INTERESTED", "POSSIBLE_BUYER", "CALLBACK", "SITE_VISIT", "BROCHURE_SENT", "CONNECTED"].includes(
        l.outcome ?? "",
      ),
    ).length;
    const noAnswer = logs.filter((l) =>
      ["NO_ANSWER", "BUSY", "SWITCHED_OFF"].includes(l.outcome ?? ""),
    ).length;
    const talkSec = logs.reduce((sum, l) => sum + (l.durationSec ?? 0), 0);
    const whatsapp = logs.filter((l) => l.provider === "WHATSAPP").length;
    const recorded = logs.filter((l) => Boolean(l.recordingUrl)).length;
    return {
      id,
      dials: logs.length,
      connects,
      noAnswer,
      talkSec,
      whatsapp,
      recorded,
      connectRate: logs.length ? Math.round((connects / logs.length) * 100) : 0,
    };
  });
  const weekMap = Object.fromEntries(weekStats.map((s) => [s.id, s]));

  const rows = callers
    .map((c) => {
      const week = weekMap[c.id] ?? {
        dials: 0,
        connects: 0,
        noAnswer: 0,
        talkSec: 0,
        whatsapp: 0,
        recorded: 0,
        connectRate: 0,
      };
      const productivity =
        (todayMap[c.id] ?? 0) * 2 +
        week.connects * 3 +
        (buyerMap[c.id] ?? 0) * 5 -
        (openMap[c.id] ?? 0) * 0.2;
      return {
        id: c.id,
        name: c.fullName,
        email: c.email,
        assigned: assignedMap[c.id] ?? 0,
        assignedToday: assignedTodayMap[c.id] ?? 0,
        closedToday: closedTodayMap[c.id] ?? 0,
        carryoverPending: carryoverMap[c.id] ?? 0,
        open: openMap[c.id] ?? 0,
        possibleBuyers: buyerMap[c.id] ?? 0,
        callsToday: todayMap[c.id] ?? 0,
        dials7d: week.dials,
        connects7d: week.connects,
        noAnswer7d: week.noAnswer,
        talkSec7d: week.talkSec,
        whatsapp7d: week.whatsapp,
        recorded7d: week.recorded,
        connectRate: week.connectRate,
        productivity: Math.round(productivity),
      };
    })
    .sort((a, b) => b.productivity - a.productivity);

  const teamCallsToday = rows.reduce((n, r) => n + r.callsToday, 0);
  const teamOpen = rows.reduce((n, r) => n + r.open, 0);
  const teamBuyers = rows.reduce((n, r) => n + r.possibleBuyers, 0);
  const teamTalkSec7d = rows.reduce((n, r) => n + r.talkSec7d, 0);
  const teamRecorded7d = rows.reduce((n, r) => n + r.recorded7d, 0);
  const avgConnect =
    rows.length > 0
      ? Math.round(rows.reduce((n, r) => n + r.connectRate, 0) / rows.length)
      : 0;

  return (
    <>
      <PageHeader
        title="Team calling desk"
        description="Compare telecaller productivity, open queues, and conversion — then drill into each person."
        actions={
          <Link href="/assign" className={cn(buttonVariants({ variant: "gold", size: "sm" }))}>
            Assign work
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: "Calls today", value: String(teamCallsToday) },
          { label: "Talk time (7d)", value: formatTalkTime(teamTalkSec7d) },
          { label: "Recorded (7d)", value: String(teamRecorded7d) },
          { label: "Avg connect % (7d)", value: `${avgConnect}%` },
          { label: "Open queue", value: String(teamOpen) },
          { label: "Possible buyers", value: String(teamBuyers) },
        ]}
      />

      {rows.length > 0 ? (
        <TeamCallingCharts
          callers={rows.map((row) => ({
            name: row.name,
            callsToday: row.callsToday,
            connects: row.connects7d,
            open: row.open,
          }))}
          connectMix={[
            {
              name: "Connected",
              value: rows.reduce((n, row) => n + row.connects7d, 0),
            },
            {
              name: "No answer",
              value: rows.reduce((n, row) => n + row.noAnswer7d, 0),
            },
          ]}
        />
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface px-6 py-10 text-center text-sm text-muted">
          No telecallers yet. Create users with the Telecaller role, then assign leads.
        </p>
      ) : (
        <div className="panel-flush overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Caller</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Assigned today</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Closed today</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Carryover pending</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Calls today</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Talk (7d)</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">WhatsApp / Rec (7d)</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Open</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Buyers</th>
                <th className="px-4 py-3 text-[12px] font-medium text-muted">Connect (7d)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={row.id}
                  className="data-row border-b border-border/80 last:border-0 transition-colors"
                >
                  <td className="px-4 py-3.5">
                    <Link href={`/admin/team-calling/${row.id}`} className="block min-w-0 group">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] tabular-nums text-muted">{index + 1}</span>
                        <span className="truncate font-semibold text-ink group-hover:text-accent group-hover:underline">
                          {row.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-muted">{row.email}</p>
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 font-semibold tabular-nums text-ink">
                    {row.assignedToday}
                  </td>
                  <td className="px-4 py-3.5 font-semibold tabular-nums text-success">
                    {row.closedToday}
                  </td>
                  <td className="px-4 py-3.5 tabular-nums">
                    {row.carryoverPending > 0 ? (
                      <Badge tone="warning">{row.carryoverPending}</Badge>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-semibold tabular-nums text-ink">
                    {row.callsToday}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-ink">
                    {formatTalkTime(row.talkSec7d)}
                  </td>
                  <td className="px-4 py-3.5 tabular-nums text-xs text-muted">
                    {row.whatsapp7d} WA · {row.recorded7d} rec
                  </td>
                  <td className="px-4 py-3.5 tabular-nums text-ink">{row.open}</td>
                  <td className="px-4 py-3.5 tabular-nums text-ink">{row.possibleBuyers}</td>
                  <td className="px-4 py-3.5 tabular-nums">
                    <span
                      className={cn(
                        "font-semibold",
                        row.connectRate >= 40
                          ? "text-success"
                          : row.connectRate >= 20
                            ? "text-warning"
                            : "text-ink",
                      )}
                    >
                      {row.connectRate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
