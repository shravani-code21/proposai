import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip } from "@/components/patterns/stat-strip";
import { StatusBadge } from "@/components/patterns/status-badge";
import { ActiveProjectBar } from "@/components/patterns/active-project-bar";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/duplicate-leads";
import { formatDate } from "@/lib/format";
import { getActiveProjectId } from "@/lib/project-context";
import { roleLabel } from "@/lib/rbac";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { loadOpsDashboard } from "@/lib/dashboard-data";
import { HomeDashboardCharts } from "./home-dashboard";
import { deskActions, deskDescription, deskPrimaryAction } from "./desk-copy";
import { TodayDesk } from "./today-desk";

export const instant = false;

export default async function SalesDashboardPage() {
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();
  const tenantId = user.tenantId;
  const projectFilter = activeProjectId ? { projectId: activeProjectId } : {};
  const isCaller = user.role === "TELECALLER";
  const isManager = isManagerOpsRole(user.role);

  const leadScope = {
    tenantId,
    ...projectFilter,
    ...(isCaller ? { assignedToId: user.id } : {}),
  };

  const todayStart = startOfDay();
  const todayEnd = endOfDay();

  const [
    leadCount,
    hotLeads,
    bookings,
    recentLeads,
    activeProject,
    openQueue,
    possibleBuyers,
    callsToday,
    sheetsCount,
    dashboard,
    assignedItemsToday,
    assignedLeadsToday,
    carryoverPending,
    followUpsPending,
    closedItemsToday,
    openItemsTotal,
    callerActiveSheets,
    dueFollowUpsToday,
  ] = await Promise.all([
    isCaller ? Promise.resolve(0) : prisma.projectLead.count({ where: leadScope }),
    isCaller ? Promise.resolve(0) : prisma.projectLead.count({ where: { ...leadScope, aiScore: { gte: 75 } } }),
    isCaller
      ? Promise.resolve(0)
      : prisma.booking.count({
          where: { tenantId, ...projectFilter, status: { not: "CANCELLED" } },
        }),
    isCaller
      ? Promise.resolve([])
      : prisma.projectLead.findMany({
          where: leadScope,
          take: 8,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            stage: true,
            callStatus: true,
            updatedAt: true,
            contact: { select: { fullName: true } },
            project: { select: { name: true } },
          },
        }),
    !isCaller && activeProjectId
      ? prisma.project.findFirst({
          where: { id: activeProjectId, tenantId },
          select: { name: true },
        })
      : Promise.resolve(null),
    prisma.projectLead.count({
      where: { ...leadScope, callStatus: { in: ["OPEN", "IN_PROGRESS"] } },
    }),
    prisma.projectLead.count({
      where: { ...leadScope, intentTag: "POSSIBLE_BUYER" },
    }),
    prisma.callLog.count({
      where: {
        calledAt: { gte: todayStart },
        ...(isCaller ? { userId: user.id } : { projectLead: { tenantId, ...projectFilter } }),
      },
    }),
    isCaller
      ? prisma.callSheet.count({
          where: {
            assignedToId: user.id,
            tenantId,
            ...projectFilter,
            status: "ACTIVE",
          },
        })
      : Promise.resolve(0),
    loadOpsDashboard({
      tenantId,
      userId: user.id,
      role: user.role,
      projectId: activeProjectId,
    }),
    isCaller
      ? prisma.callSheetItem.count({
          where: {
            callSheet: {
              tenantId,
              assignedToId: user.id,
              ...projectFilter,
              allottedDate: { gte: todayStart, lte: todayEnd },
            },
          },
        })
      : Promise.resolve(0),
    isCaller
      ? prisma.projectLead.count({
          where: {
            ...leadScope,
            assignedAt: { gte: todayStart },
          },
        })
      : Promise.resolve(0),
    isCaller
      ? prisma.callSheetItem.count({
          where: {
            status: { in: ["PENDING", "OPEN"] },
            callSheet: {
              tenantId,
              assignedToId: user.id,
              status: "ACTIVE",
              ...projectFilter,
              allottedDate: { lt: todayStart },
            },
          },
        })
      : Promise.resolve(0),
    isCaller
      ? prisma.projectLead.count({
          where: {
            ...leadScope,
            callStatus: { in: ["OPEN", "IN_PROGRESS"] },
            nextFollowUpAt: { lte: todayEnd, not: null },
          },
        })
      : Promise.resolve(0),
    isCaller
      ? prisma.callSheetItem.count({
          where: {
            completedAt: { gte: todayStart },
            callSheet: {
              tenantId,
              assignedToId: user.id,
              ...projectFilter,
            },
          },
        })
      : Promise.resolve(0),
    isCaller
      ? prisma.callSheetItem.count({
          where: {
            status: { in: ["PENDING", "OPEN"] },
            callSheet: {
              tenantId,
              assignedToId: user.id,
              status: "ACTIVE",
              ...projectFilter,
            },
          },
        })
      : Promise.resolve(0),
    isCaller
      ? prisma.callSheet.findMany({
          where: {
            tenantId,
            assignedToId: user.id,
            status: "ACTIVE",
            ...projectFilter,
          },
          orderBy: [{ allottedDate: "desc" }, { updatedAt: "desc" }],
          include: {
            project: { select: { name: true } },
            items: { select: { status: true } },
          },
        })
      : Promise.resolve([]),
    prisma.projectLead.findMany({
      where: {
        ...leadScope,
        stage: { not: "LOST" },
        callStatus: { in: ["OPEN", "IN_PROGRESS"] },
        nextFollowUpAt: { not: null, lte: todayEnd },
      },
      orderBy: { nextFollowUpAt: "asc" },
      take: 10,
      include: {
        contact: { select: { fullName: true } },
        project: { select: { name: true } },
      },
    }),
  ]);

  const assignedToday = assignedItemsToday + assignedLeadsToday;
  const closedToday = closedItemsToday > 0 ? closedItemsToday : 0;
  const closureDenom = closedToday + openItemsTotal;
  const closureRate = closureDenom > 0 ? Math.round((closedToday / closureDenom) * 100) : 0;

  const tips: Record<string, { title: string; href: string; blurb: string }[]> = {
    TELECALLER: [
      { title: "My call sheets", href: "/call-sheets", blurb: "The names assigned to you today" },
      { title: "My follow-ups", href: "/follow-ups", blurb: "No-answer and callbacks still open" },
      { title: "My call log", href: "/calls", blurb: "Every conversation you already logged" },
    ],
    FIELD_SALES: [
      { title: "Site visits", href: "/site-visits", blurb: "Today’s gallery schedule" },
      { title: "Inventory", href: "/projects", blurb: "Hold a unit from the stacking plan" },
      { title: "Bookings", href: "/bookings", blurb: "Tokens you have taken" },
    ],
    ACCOUNTS: [
      { title: "Closures", href: "/bookings", blurb: "Confirm tokens and keep the file moving" },
      { title: "Reports", href: "/reports", blurb: "Leads, follow-ups, and closures" },
    ],
    POST_SALES: [
      { title: "Bookings", href: "/bookings", blurb: "Customers after the token" },
      { title: "Contacts", href: "/contacts", blurb: "Find a buyer without hunting through leads" },
    ],
    SITE_ENGINEER: [
      { title: "Projects", href: "/projects", blurb: "Towers, units, and live status" },
      { title: "Site visits", href: "/site-visits", blurb: "Who is coming to site today" },
    ],
    CP_MANAGER: [
      { title: "Partner leads", href: "/leads", blurb: "Referrals sitting in the pipeline" },
      { title: "Projects", href: "/projects", blurb: "Which developments partners can sell" },
    ],
    DEFAULT: [
      { title: "Assign work", href: "/assign", blurb: "Give today’s list to a telecaller" },
      { title: "Team calling", href: "/admin/team-calling", blurb: "Who is productive right now" },
      { title: "Reports", href: "/reports", blurb: "Funnel, sources, and inventory" },
    ],
  };

  const managerTips = [
    { title: "Add project", href: "/projects/new", blurb: "Open a new development and seed inventory" },
    { title: "Assign work", href: "/assign", blurb: "Give a call sheet to a telecaller" },
    { title: "Team calling", href: "/admin/team-calling", blurb: "Who is connecting, who is stuck" },
    { title: "Reports", href: "/reports", blurb: "Leads, follow-ups, and closures" },
  ];

  const shortcuts = isManager ? managerTips : (tips[user.role] ?? tips.DEFAULT);
  const primary = deskPrimaryAction(user.role);
  const callerPrimaryHref =
    isCaller && callerActiveSheets[0] ? `/call-sheets/${callerActiveSheets[0].id}` : primary.href;

  const stats = isCaller
    ? [
        { label: "My open queue", value: String(openQueue), hint: `${openItemsTotal} on active sheets` },
        { label: "Calls today", value: String(callsToday), hint: `${closureRate}% sheet closure` },
        { label: "Possible buyers", value: String(possibleBuyers) },
        { label: "Active sheets", value: String(sheetsCount), hint: carryoverPending > 0 ? `${carryoverPending} carryover open` : "All caught up" },
      ]
    : [
        { label: "Active leads", value: String(leadCount), hint: `${hotLeads} AI-hot` },
        {
          label: "Overdue follow-ups",
          value: String(dashboard.today.overdueFollowUps),
        },
        { label: "Calls today", value: String(callsToday) },
        { label: "Closed bookings", value: String(dashboard.today.bookedCount) },
      ];

  return (
    <>
      <PageHeader
        title={`Good day, ${user.fullName.split(" ")[0]}`}
        description={`${roleLabel(user.role)} · ${deskDescription(user.role)}`}
        actions={
          <Link href={callerPrimaryHref} className="w-full sm:w-auto">
            <Button variant="accent" size="sm" className="h-11 w-full text-sm sm:h-9 sm:w-auto sm:text-xs">
              {primary.label}
            </Button>
          </Link>
        }
      />
      {!isCaller ? <ActiveProjectBar projectName={activeProject?.name ?? null} /> : null}
      {!isCaller ? <StatStrip items={stats} /> : null}
      <TodayDesk
        actions={deskActions(user.role, dashboard.today, {
          callsToday,
          assignedToday,
          carryoverPending,
          followUpsPending,
          closedToday,
          closureRate,
        })}
      />
      {dueFollowUpsToday.length > 0 ? (
        <PageSection
          title={`Follow-ups due today (${dueFollowUpsToday.length})`}
          description="Callbacks & missed calls scheduled for today or overdue — don't miss a lead."
          action={
            <Link href="/follow-ups" className="text-[13px] font-medium text-accent hover:underline">
              Open follow-ups
            </Link>
          }
        >
          <ListPanel>
            {dueFollowUpsToday.map((lead, i) => {
              const overdue = Boolean(
                lead.nextFollowUpAt && lead.nextFollowUpAt < todayStart,
              );
              return (
                <Link
                  key={lead.id}
                  href={`/leads/${lead.id}`}
                  className={`flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-bg/80 sm:flex-row sm:items-center sm:justify-between ${
                    i > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[14px] font-semibold text-ink">
                        {lead.contact.fullName}
                      </span>
                      {overdue ? <Badge tone="danger">Overdue</Badge> : null}
                      {lead.lastDisposition ? (
                        <Badge tone="warning">
                          {lead.lastDisposition.replace(/_/g, " ")}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{lead.project.name}</p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold tabular-nums ${
                      overdue ? "text-danger" : "text-accent-ink"
                    }`}
                  >
                    {lead.nextFollowUpAt
                      ? formatDate(lead.nextFollowUpAt, "dd MMM, h:mm a")
                      : "Today"}
                  </span>
                </Link>
              );
            })}
          </ListPanel>
        </PageSection>
      ) : null}
      {isCaller ? (
        <PageSection
          title="Your call sheets"
          description="Tap Start calling to dial your leads."
          action={
            <Link href="/call-sheets" className="text-[13px] font-medium text-accent hover:underline">
              All sheets
            </Link>
          }
        >
          <ListPanel>
            {callerActiveSheets.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">
                No active call sheets assigned right now.
              </p>
            ) : (
              callerActiveSheets.map((sheet, i) => {
                const closed = sheet.items.filter(
                  (item) => item.status === "DONE" || item.status === "SKIPPED",
                ).length;
                const remaining = sheet.items.filter(
                  (item) => item.status === "PENDING" || item.status === "OPEN",
                ).length;
                const isCarryover = sheet.allottedDate < todayStart;

                return (
                  <div
                    key={sheet.id}
                    className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                      i > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/call-sheets/${sheet.id}`}
                          className="text-[15px] font-semibold text-ink hover:text-accent hover:underline"
                        >
                          {sheet.name}
                        </Link>
                        {isCarryover ? <Badge tone="warning">Carryover</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {sheet.project.name} · {formatDate(sheet.allottedDate)} ·{" "}
                        <span className="font-medium text-ink">{remaining} left</span> · {closed} done
                      </p>
                    </div>
                    <Link
                      href={`/call-sheets/${sheet.id}`}
                      className="inline-flex h-10 w-full shrink-0 items-center justify-center rounded-[10px] bg-accent px-4 text-sm font-semibold text-white shadow-[0_2px_6px_rgba(37,99,235,0.25)] hover:bg-accent-hover sm:h-9 sm:w-auto sm:text-xs"
                    >
                      Start calling →
                    </Link>
                  </div>
                );
              })
            )}
          </ListPanel>
        </PageSection>
      ) : (
        <>
          <HomeDashboardCharts
            role={user.role}
            stages={dashboard.stages}
            sources={dashboard.sources}
            inventory={dashboard.inventory}
            bookings={dashboard.bookings}
            visits={dashboard.visits}
            dispositions={dashboard.dispositions}
            activity={dashboard.activity}
          />

          <PageSection title="Next steps">
            <ListPanel>
              {shortcuts.map((s, i) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className={`flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-bg/80 ${
                    i > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-ink">{s.title}</p>
                    <p className="mt-0.5 text-[13px] text-muted">{s.blurb}</p>
                  </div>
                  <span className="text-[13px] text-accent">Open</span>
                </Link>
              ))}
            </ListPanel>
          </PageSection>

          <PageSection
            title="Recently touched leads"
            action={
              <Link href="/leads" className="text-[13px] font-medium text-accent hover:underline">
                View all
              </Link>
            }
          >
            <ListPanel>
              {recentLeads.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">
                  No leads in this scope.
                </p>
              ) : (
                recentLeads.map((lead, i) => (
                  <Link
                    key={lead.id}
                    href={`/leads/${lead.id}`}
                    className={`flex flex-wrap items-center gap-3 px-4 py-3.5 text-sm transition-colors hover:bg-bg/80 ${
                      i > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <span className="min-w-[140px] font-medium text-ink">
                      {lead.contact.fullName}
                    </span>
                    <span className="text-muted">{lead.project.name}</span>
                    <StatusBadge status={lead.stage} kind="lead" />
                    {lead.callStatus ? <StatusBadge status={lead.callStatus} /> : null}
                    <span className="ml-auto text-[12px] tabular-nums text-muted">
                      {formatDate(lead.updatedAt)}
                    </span>
                  </Link>
                ))
              )}
            </ListPanel>
          </PageSection>

          <p className="text-[13px] text-muted">
            {bookings} live bookings in this view
            {isManager ? ` · ${openQueue} leads still waiting on a call` : null}.
          </p>
        </>
      )}
    </>
  );
}
