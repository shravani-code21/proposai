import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  MessageCircle,
  PhoneCall,
  Plus,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { StatStrip, type StatItem } from "@/components/patterns/stat-strip";
import { StatusBadge } from "@/components/patterns/status-badge";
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
    isCaller
      ? Promise.resolve(0)
      : prisma.projectLead.count({ where: { ...leadScope, aiScore: { gte: 75 } } }),
    isCaller
      ? Promise.resolve(0)
      : prisma.booking.count({
          where: { tenantId, ...projectFilter, status: { not: "CANCELLED" } },
        }),
    isCaller
      ? Promise.resolve([])
      : prisma.projectLead.findMany({
          where: leadScope,
          take: 6,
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
      take: 8,
      select: {
        id: true,
        lastDisposition: true,
        nextFollowUpAt: true,
        contact: { select: { fullName: true } },
        project: { select: { name: true } },
      },
    }),
  ]);

  const assignedToday = assignedItemsToday + assignedLeadsToday;
  const closedToday = closedItemsToday > 0 ? closedItemsToday : 0;
  const closureDenom = closedToday + openItemsTotal;
  const closureRate = closureDenom > 0 ? Math.round((closedToday / closureDenom) * 100) : 0;

  type ShortcutTile = { title: string; href: string; blurb: string; icon: React.ReactNode };

  const tips: Record<string, ShortcutTile[]> = {
    TELECALLER: [
      { title: "Call sheets", href: "/call-sheets", blurb: "Assigned today", icon: <ClipboardList className="h-4 w-4" /> },
      { title: "Follow-ups", href: "/follow-ups", blurb: "Callbacks due", icon: <CalendarClock className="h-4 w-4" /> },
      { title: "WhatsApp", href: "/whatsapp", blurb: "Your customer chats", icon: <MessageCircle className="h-4 w-4" /> },
      { title: "Leads", href: "/leads", blurb: "All your buckets", icon: <Users className="h-4 w-4" /> },
    ],
    FIELD_SALES: [
      { title: "Site visits", href: "/site-visits", blurb: "Gallery schedule", icon: <CalendarClock className="h-4 w-4" /> },
      { title: "Inventory", href: "/projects", blurb: "Hold a unit", icon: <Building2 className="h-4 w-4" /> },
      { title: "Bookings", href: "/bookings", blurb: "Tokens taken", icon: <CheckCircle2 className="h-4 w-4" /> },
      { title: "WhatsApp", href: "/whatsapp", blurb: "Customer chats", icon: <MessageCircle className="h-4 w-4" /> },
    ],
    ACCOUNTS: [
      { title: "Closures", href: "/bookings", blurb: "Confirm tokens", icon: <CheckCircle2 className="h-4 w-4" /> },
      { title: "Reports", href: "/reports", blurb: "Sales & funnel", icon: <BarChart3 className="h-4 w-4" /> },
    ],
    POST_SALES: [
      { title: "Bookings", href: "/bookings", blurb: "Post-token files", icon: <CheckCircle2 className="h-4 w-4" /> },
      { title: "Contacts", href: "/contacts", blurb: "Find a buyer", icon: <Users className="h-4 w-4" /> },
    ],
    SITE_ENGINEER: [
      { title: "Projects", href: "/projects", blurb: "Towers & units", icon: <Building2 className="h-4 w-4" /> },
      { title: "Site visits", href: "/site-visits", blurb: "Today’s schedule", icon: <CalendarClock className="h-4 w-4" /> },
    ],
    CP_MANAGER: [
      { title: "Partner leads", href: "/leads", blurb: "CP referrals", icon: <Users className="h-4 w-4" /> },
      { title: "Projects", href: "/projects", blurb: "Sellable inventory", icon: <Building2 className="h-4 w-4" /> },
    ],
    DEFAULT: [
      { title: "Assign work", href: "/assign", blurb: "Allot sheets", icon: <ClipboardList className="h-4 w-4" /> },
      { title: "Team calling", href: "/admin/team-calling", blurb: "Live progress", icon: <PhoneCall className="h-4 w-4" /> },
      { title: "Reports", href: "/reports", blurb: "Funnel & sources", icon: <BarChart3 className="h-4 w-4" /> },
      { title: "WhatsApp", href: "/whatsapp", blurb: "Team inbox", icon: <MessageCircle className="h-4 w-4" /> },
    ],
  };

  const managerShortcuts: ShortcutTile[] = [
    { title: "Add project", href: "/projects/new", blurb: "New tower & units", icon: <Plus className="h-4 w-4" /> },
    { title: "Assign work", href: "/assign", blurb: "Allot call sheets", icon: <ClipboardList className="h-4 w-4" /> },
    { title: "Team calling", href: "/admin/team-calling", blurb: "Live caller stats", icon: <PhoneCall className="h-4 w-4" /> },
    { title: "Reports", href: "/reports", blurb: "Funnel & closures", icon: <BarChart3 className="h-4 w-4" /> },
  ];

  const shortcuts = isManager ? managerShortcuts : (tips[user.role] ?? tips.DEFAULT);
  const primary = deskPrimaryAction(user.role);
  const callerPrimaryHref =
    isCaller && callerActiveSheets[0] ? `/call-sheets/${callerActiveSheets[0].id}` : primary.href;

  const followUpsTotalDue = dashboard.today.overdueFollowUps + dashboard.today.followUpsDue;

  // One clean, non-duplicated KPI strip with crisp white cards + icons + links
  const stats: StatItem[] = isCaller
    ? [
        {
          label: "Open queue",
          value: String(openQueue),
          hint: `${openItemsTotal} on active sheets`,
          href: "/call-sheets",
          icon: <ClipboardList className="h-4 w-4" />,
          tone: "accent",
        },
        {
          label: "Calls today",
          value: String(callsToday),
          hint: `${closureRate}% sheet closure`,
          href: "/calls",
          icon: <PhoneCall className="h-4 w-4" />,
          tone: "success",
        },
        {
          label: "Possible buyers",
          value: String(possibleBuyers),
          hint: "Marked interested",
          href: "/leads",
          icon: <Users className="h-4 w-4" />,
          tone: "default",
        },
        {
          label: "Active sheets",
          value: String(sheetsCount),
          hint: carryoverPending > 0 ? `${carryoverPending} carryover` : "All caught up",
          href: "/call-sheets",
          icon: <Clock className="h-4 w-4" />,
          tone: carryoverPending > 0 ? "warning" : "default",
        },
      ]
    : [
        {
          label: "Active leads",
          value: String(leadCount),
          hint: hotLeads > 0 ? `${hotLeads} AI-hot` : "In pipeline",
          href: "/leads",
          icon: <Users className="h-4 w-4" />,
          tone: "accent",
        },
        {
          label: "Calls today",
          value: String(callsToday),
          hint: `${openQueue} waiting to call`,
          href: "/calls",
          icon: <PhoneCall className="h-4 w-4" />,
          tone: "success",
        },
        {
          label: "Follow-ups due",
          value: String(followUpsTotalDue),
          hint:
            dashboard.today.overdueFollowUps > 0
              ? `${dashboard.today.overdueFollowUps} overdue`
              : "On track today",
          href: "/follow-ups",
          icon: <Clock className="h-4 w-4" />,
          tone:
            dashboard.today.overdueFollowUps > 0
              ? "danger"
              : followUpsTotalDue > 0
                ? "warning"
                : "default",
        },
        {
          label: "Closed bookings",
          value: String(dashboard.today.bookedCount),
          hint: `${dashboard.today.tokensPending} tokens pending`,
          href: "/bookings",
          icon: <CheckCircle2 className="h-4 w-4" />,
          tone: "default",
        },
      ];

  const queueItems = deskActions(user.role, dashboard.today, {
    callsToday,
    assignedToday,
    carryoverPending,
    followUpsPending,
    closedToday,
    closureRate,
  });

  return (
    <>
      <PageHeader
        title={`Good day, ${user.fullName.split(" ")[0]}`}
        description={`${roleLabel(user.role)} · ${deskDescription(user.role)}`}
        actions={
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Link href="/whatsapp" className="sm:order-1">
              <Button variant="outline" size="sm" className="h-10 px-3 sm:h-9">
                <MessageCircle className="h-4 w-4 text-accent" />
                <span className="hidden min-[400px]:inline">WhatsApp</span>
              </Button>
            </Link>
            <Link href={callerPrimaryHref} className="flex-1 sm:order-2 sm:flex-none">
              <Button variant="accent" size="sm" className="h-10 w-full text-[13.5px] sm:h-9 sm:w-auto sm:text-xs">
                {primary.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        }
      />

      {/* Row 1: Single unified 4-card KPI strip (zero duplicates) */}
      <StatStrip items={stats} />

      {/* Row 2: 2-Column Action Workspace (stacks cleanly on mobile) */}
      <div className="ios-stagger mb-6 grid gap-4 sm:mb-8 sm:gap-5 xl:grid-cols-[1.45fr_1fr] xl:items-start">
        {/* Left: Primary Work Queues */}
        <div className="space-y-4 sm:space-y-5">
          {isCaller ? (
            <PageSection
              title="Your call sheets"
              description="Tap Start calling to work your assigned list."
              action={
                <Link href="/call-sheets" className="text-[12.5px] font-medium text-accent hover:underline">
                  All sheets
                </Link>
              }
              className="mb-0"
            >
              <ListPanel>
                {callerActiveSheets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                    <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                      <ClipboardList className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-medium text-ink">No active call sheets yet</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Your manager will assign sheets here when ready.
                    </p>
                  </div>
                ) : (
                  callerActiveSheets.map((sheet, i) => {
                    const total = sheet.items.length;
                    const closed = sheet.items.filter(
                      (item) => item.status === "DONE" || item.status === "SKIPPED",
                    ).length;
                    const remaining = sheet.items.filter(
                      (item) => item.status === "PENDING" || item.status === "OPEN",
                    ).length;
                    const pct = total > 0 ? Math.round((closed / total) * 100) : 0;
                    const isCarryover = sheet.allottedDate < todayStart;

                    return (
                      <div
                        key={sheet.id}
                        className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between ${
                          i > 0 ? "border-t border-border" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/call-sheets/${sheet.id}`}
                              className="truncate text-[14.5px] font-semibold text-ink hover:text-accent hover:underline"
                            >
                              {sheet.name}
                            </Link>
                            {isCarryover ? <Badge tone="warning">Carryover</Badge> : null}
                          </div>
                          <p className="mt-0.5 text-[12.5px] text-muted">
                            {sheet.project.name} · {formatDate(sheet.allottedDate)} ·{" "}
                            <span className="font-semibold text-ink">{remaining} left</span> · {closed} done
                          </p>
                          <div className="mt-2 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-bg-elevated">
                            <div
                              className="h-full rounded-full bg-accent transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <Link
                          href={`/call-sheets/${sheet.id}`}
                          className="inline-flex h-10 w-full shrink-0 items-center justify-center rounded-xl bg-accent px-4 text-[13px] font-semibold text-white shadow-[0_2px_6px_rgba(37,99,235,0.22)] hover:bg-accent-hover sm:h-9 sm:w-auto sm:text-xs"
                        >
                          Start calling →
                        </Link>
                      </div>
                    );
                  })
                )}
              </ListPanel>
            </PageSection>
          ) : null}

          {/* Follow-ups due today */}
          <PageSection
            title={
              dueFollowUpsToday.length > 0
                ? `Follow-ups due today (${dueFollowUpsToday.length})`
                : "Follow-ups due today"
            }
            description="Callbacks & missed calls scheduled for today or overdue."
            action={
              <Link href="/follow-ups" className="text-[12.5px] font-medium text-accent hover:underline">
                Open follow-ups
              </Link>
            }
            className="mb-0"
          >
            <ListPanel>
              {dueFollowUpsToday.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-9 text-center">
                  <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-success-bg text-success">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-medium text-ink">All caught up on follow-ups</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Scheduled callbacks for today will appear here automatically.
                  </p>
                </div>
              ) : (
                dueFollowUpsToday.map((lead, i) => {
                  const overdue = Boolean(
                    lead.nextFollowUpAt && lead.nextFollowUpAt < todayStart,
                  );
                  return (
                    <Link
                      key={lead.id}
                      href={`/leads/${lead.id}`}
                      className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-bg/80 ${
                        i > 0 ? "border-t border-border" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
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
                        <p className="mt-0.5 truncate text-xs text-muted">{lead.project.name}</p>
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
                })
              )}
            </ListPanel>
          </PageSection>

          {/* Recently touched leads (managers/non-callers) */}
          {!isCaller ? (
            <PageSection
              title="Recently touched leads"
              action={
                <Link href="/leads" className="text-[12.5px] font-medium text-accent hover:underline">
                  View all
                </Link>
              }
              className="mb-0"
            >
              <ListPanel>
                {recentLeads.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-9 text-center">
                    <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                      <Users className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-medium text-ink">No leads yet</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Upload a call sheet from{" "}
                      <Link href="/assign" className="font-medium text-accent hover:underline">
                        Assign work
                      </Link>{" "}
                      to get started.
                    </p>
                  </div>
                ) : (
                  recentLeads.map((lead, i) => (
                    <Link
                      key={lead.id}
                      href={`/leads/${lead.id}`}
                      className={`flex flex-wrap items-center gap-2.5 px-4 py-3 text-sm transition-colors hover:bg-bg/80 ${
                        i > 0 ? "border-t border-border" : ""
                      }`}
                    >
                      <span className="min-w-[130px] font-medium text-ink">
                        {lead.contact.fullName}
                      </span>
                      <span className="text-xs text-muted">{lead.project.name}</span>
                      <StatusBadge status={lead.stage} kind="lead" />
                      {lead.callStatus ? <StatusBadge status={lead.callStatus} /> : null}
                      <span className="ml-auto text-[11.5px] tabular-nums text-muted">
                        {formatDate(lead.updatedAt)}
                      </span>
                    </Link>
                  ))
                )}
              </ListPanel>
            </PageSection>
          ) : null}
        </div>

        {/* Right: Action Queues + Quick Actions */}
        <div className="space-y-4 sm:space-y-5">
          <PageSection
            title="Action queues"
            description="Jump straight into what needs a person."
            className="mb-0"
          >
            <ListPanel>
              {queueItems.map((q, i) => (
                <Link
                  key={q.label}
                  href={q.href}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-bg/80 ${
                    i > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[13.5px] font-semibold text-ink">{q.label}</p>
                      {q.badge ? (
                        <Badge
                          tone={
                            q.tone === "danger"
                              ? "danger"
                              : q.tone === "warn"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {q.badge}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-muted">{q.hint}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`min-w-[2.25rem] rounded-lg px-2 py-1 text-center text-[13px] font-semibold tabular-nums ${
                        q.tone === "danger"
                          ? "bg-danger-bg text-danger"
                          : q.tone === "warn"
                            ? "bg-warning-bg text-warning"
                            : "bg-bg text-ink"
                      }`}
                    >
                      {q.value}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-2" />
                  </div>
                </Link>
              ))}
            </ListPanel>
          </PageSection>

          <PageSection title="Quick actions" className="mb-0">
            <div className="ios-stagger grid grid-cols-2 gap-2.5 sm:gap-3">
              {shortcuts.map((s) => (
                <Link
                  key={s.href + s.title}
                  href={s.href}
                  className="tap-card ios-press flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3 shadow-[var(--shadow-sm)] hover:border-accent/35 sm:p-3.5"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-soft text-accent sm:h-8 sm:w-8">
                    {s.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-ink sm:text-[13.5px]">
                      {s.title}
                    </p>
                    <p className="truncate text-[10.5px] text-muted sm:text-[11.5px]">{s.blurb}</p>
                  </div>
                </Link>
              ))}
            </div>
          </PageSection>
        </div>
      </div>

      {/* Row 3: Analytics below the actionable desk */}
      {!isCaller ? (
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
          <p className="text-[12.5px] text-muted">
            {bookings} live bookings in this view
            {isManager ? ` · ${openQueue} leads waiting on a call` : null}.
          </p>
        </>
      ) : null}
    </>
  );
}
