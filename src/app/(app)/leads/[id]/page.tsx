import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { Badge } from "@/components/ui/badge";
import { LeadUpdateForm } from "@/components/leads/lead-update-form";
import { RescoreButton } from "@/components/leads/rescore-button";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { findDuplicateActiveCallers } from "@/lib/duplicate-leads";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  canSellUnits,
  canUpdateLead,
  canViewUnmaskedPhone,
  isManagerRole,
  maskPhone,
} from "@/lib/rbac";
import { LeadDeals, type DealRecord } from "@/components/leads/lead-deals";
import { LeadCallRecorder } from "@/components/leads/lead-call-recorder";
import { LeadProjectBriefButton } from "@/components/leads/lead-project-brief-button";
import { LeadTransfer } from "@/components/leads/lead-transfer";
import { LeadVisits } from "@/components/leads/lead-visits";
import { getProjectBriefData } from "@/lib/project-brief";
import { formatDuration } from "@/lib/format";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireAppSession();

  const lead = await prisma.projectLead.findFirst({
    where: {
      id,
      tenantId: user.tenantId,
      ...(user.role === "TELECALLER" ? { assignedToId: user.id } : {}),
    },
    include: {
      contact: true,
      project: true,
      assignedTo: true,
      callLogs: {
        orderBy: { calledAt: "desc" },
        take: 10,
        include: { user: true, aiAnalysis: true },
      },
      siteVisits: { orderBy: { scheduledAt: "desc" }, take: 10, include: { user: true } },
    },
  });

  if (!lead) notFound();

  const unmasked = canViewUnmaskedPhone(user.role);
  const phone = unmasked ? lead.contact.phone : maskPhone(lead.contact.phone);
  const manager = isManagerRole(user.role);
  const seller = canSellUnits(user.role);
  const waDigits = lead.contact.phone.replace(/\D/g, "");

  const canTransfer = canUpdateLead(user.role) || manager;

  const [
    executives,
    callers,
    projects,
    duplicateMap,
    units,
    holds,
    sheets,
    bookings,
    projectBrief,
  ] = await Promise.all([
    prisma.user.findMany({
      where: {
        tenantId: lead.tenantId,
        isActive: true,
        role: { in: ["FIELD_SALES", "SALES_MANAGER", "PROJECT_HEAD", "DIRECTOR", "SUPER_ADMIN"] },
      },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
    canTransfer
      ? prisma.user.findMany({
          where: {
            tenantId: lead.tenantId,
            isActive: true,
            role: {
              in: [
                "TELECALLER",
                "SALES_MANAGER",
                "FIELD_SALES",
                "PROJECT_HEAD",
                "DIRECTOR",
                "SUPER_ADMIN",
              ],
            },
          },
          select: { id: true, fullName: true, role: true },
          orderBy: { fullName: "asc" },
        })
      : Promise.resolve([]),
    canTransfer
      ? prisma.project.findMany({
          where: { tenantId: lead.tenantId },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    findDuplicateActiveCallers(lead.tenantId, [lead.contactId]),
    seller
      ? prisma.unit.findMany({
          where: {
            tower: { projectId: lead.projectId },
            OR: [
              { status: "AVAILABLE" },
              { unitHolds: { some: { projectLeadId: lead.id, status: "ACTIVE" } } },
            ],
          },
          include: { tower: { select: { name: true } } },
          orderBy: [{ tower: { sortOrder: "asc" } }, { unitNumber: "asc" }],
          take: 400,
        })
      : Promise.resolve([]),
    prisma.unitHold.findMany({
      where: { projectLeadId: lead.id },
      include: { unit: { include: { tower: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.costSheet.findMany({
      where: { projectLeadId: lead.id },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.booking.findMany({
      where: { projectLeadId: lead.id },
      include: { unit: { include: { tower: { select: { name: true } } } } },
      orderBy: { bookedAt: "desc" },
    }),
    getProjectBriefData(lead.tenantId, lead.projectId),
  ]);

  const duplicateInfo = duplicateMap.get(lead.contactId);

  const unitHref = (unitId: string) => `/projects/${lead.projectId}/units/${unitId}`;
  const records: DealRecord[] = [
    ...bookings.map((b) => ({
      id: b.id,
      kind: "booking" as const,
      title: `Booking · ${b.unit.tower.name} · ${b.unit.unitNumber}`,
      status: b.status,
      detail: `${b.tokenNumber ?? "No token no."} · token ${formatCurrency(b.bookingAmount)} · ${formatDate(b.bookedAt)}`,
      href: "/bookings",
    })),
    ...holds.map((h) => ({
      id: h.id,
      kind: "hold" as const,
      title: `Hold · ${h.unit.tower.name} · ${h.unit.unitNumber}`,
      status: h.status,
      detail: ["ACTIVE", "PENDING_APPROVAL"].includes(h.status)
        ? `until ${formatDate(h.expiresAt, "dd MMM, h:mm a")}${h.reason ? ` · ${h.reason}` : ""}`
        : formatDate(h.releasedAt ?? h.expiresAt),
      href: unitHref(h.unitId),
      canRelease:
        ["ACTIVE", "PENDING_APPROVAL"].includes(h.status) && (manager || h.userId === user.id),
    })),
    ...sheets.map((s) => ({
      id: s.id,
      kind: "quote" as const,
      title: `Quote · ${s.name}`,
      status: s.status,
      detail: `${formatCurrency(s.total)}${s.discount ? ` · ${formatCurrency(s.discount)} off` : ""}`,
      href: s.unitId ? unitHref(s.unitId) : "/cost-sheets",
    })),
  ];

  return (
    <>
      <PageHeader
        title={lead.contact.fullName}
        description={`${lead.project.name} · Lead`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={lead.stage} kind="lead" />
            {projectBrief ? (
              <LeadProjectBriefButton
                project={projectBrief}
                lead={{
                  id: lead.id,
                  contactName: lead.contact.fullName,
                  phone,
                }}
              />
            ) : null}
            {unmasked ? (
              <>
                <a
                  href={`tel:${lead.contact.phone}`}
                  className="text-[13px] font-medium text-accent hover:underline"
                >
                  Call
                </a>
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[13px] font-medium text-accent hover:underline"
                >
                  WhatsApp
                </a>
              </>
            ) : null}
            <Link
              href="/leads"
              className="text-[13px] font-medium text-muted transition-colors hover:text-ink"
            >
              Leads
            </Link>
          </div>
        }
      />

      {duplicateInfo?.isDuplicate ? (
        <div className="mb-6 rounded-2xl border border-warning/35 bg-warning-bg px-4 py-3.5 text-sm text-ink">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            <span className="font-semibold text-warning">Duplicate Caller Alert</span>
            <Badge tone="warning">
              Active with {duplicateInfo.distinctCallers} callers
            </Badge>
          </div>
          <p className="mt-1.5 text-[13px] text-ink-soft">
            This contact is currently open in multiple active caller queues or leads:
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {duplicateInfo.touches.map((touch) => (
              <li
                key={`${touch.userId}:${touch.projectId}:${touch.sheetId ?? touch.leadId}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-warning/25 bg-surface px-2.5 py-1 text-xs"
              >
                <span className="font-medium text-ink">{touch.fullName}</span>
                <span className="text-muted">· {touch.projectName}</span>
                {touch.sheetName ? (
                  <span className="text-muted">({touch.sheetName})</span>
                ) : null}
                {touch.leadId !== lead.id ? (
                  <Link
                    href={`/leads/${touch.leadId}`}
                    className="ml-1 font-medium text-accent hover:underline"
                  >
                    Open
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PageSection title="Contact & pipeline">
        <ListPanel className="p-5 sm:p-6">
          <DetailGrid
            items={[
              { label: "Phone", value: phone },
              { label: "Email", value: lead.contact.email ?? "—" },
              { label: "City", value: lead.contact.city ?? "—" },
              { label: "Source", value: lead.source ?? "—" },
              {
                label: "AI score",
                value: lead.aiScore != null ? String(lead.aiScore) : "—",
              },
              {
                label: "Budget",
                value:
                  lead.budgetMin || lead.budgetMax
                    ? `${formatCurrency(lead.budgetMin)} – ${formatCurrency(lead.budgetMax)}`
                    : "—",
              },
              { label: "Assignee", value: lead.assignedTo?.fullName ?? "—" },
              {
                label: "Call status",
                value: lead.callStatus ? <StatusBadge status={lead.callStatus} /> : "—",
              },
            ]}
          />
          {lead.aiScoreReason ? (
            <p className="mt-4 border-t border-border pt-4 text-[13px] text-muted">
              {lead.aiScoreReason}
            </p>
          ) : null}
          {canTransfer ? (
            <div className="mt-4 space-y-4 border-t border-border pt-4">
              {canUpdateLead(user.role) ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <RescoreButton leadId={lead.id} />
                </div>
              ) : null}
              <div className="rounded-xl border border-border bg-bg p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  Transfer / reassign lead
                </p>
                <LeadTransfer
                  leadId={lead.id}
                  currentProjectId={lead.projectId}
                  currentAssigneeId={lead.assignedToId}
                  projects={projects}
                  callers={callers}
                />
              </div>
            </div>
          ) : null}
        </ListPanel>
      </PageSection>

      {canUpdateLead(user.role) ? (
        <PageSection title="Update lead">
          <ListPanel className="p-5 sm:p-6">
            <LeadUpdateForm
              leadId={lead.id}
              initial={{
                stage: lead.stage,
                notes: lead.notes,
                preferredUnit: lead.preferredUnit,
                budgetMin: lead.budgetMin,
                budgetMax: lead.budgetMax,
              }}
            />
          </ListPanel>
        </PageSection>
      ) : null}

      {canUpdateLead(user.role) ? (
        <PageSection
          title="Call & record"
          description="Track normal or WhatsApp calls, attach recordings, and save talk duration."
        >
          <ListPanel className="p-5 sm:p-6">
            <LeadCallRecorder
              leadId={lead.id}
              phone={lead.contact.phone}
              canDialDirect={unmasked}
            />
          </ListPanel>
        </PageSection>
      ) : null}

      <PageSection title="Call timeline">
        <ListPanel>
          {lead.callLogs.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">No calls logged yet.</p>
          ) : (
            lead.callLogs.map((call, i) => {
              const providerLabel =
                call.provider === "WHATSAPP"
                  ? "WhatsApp"
                  : call.provider === "EXOTEL"
                    ? "Exotel"
                    : "Normal";
              return (
                <div
                  key={call.id}
                  className={`px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[14px] text-ink">
                      {call.direction} ·{" "}
                      <span className="capitalize">
                        {(call.outcome ?? "No outcome").replace(/_/g, " ").toLowerCase()}
                      </span>
                    </p>
                    <Badge tone={call.provider === "WHATSAPP" ? "success" : "neutral"}>
                      {providerLabel}
                    </Badge>
                    {call.durationSec != null ? (
                      <span className="font-mono text-[12px] text-muted">
                        {formatDuration(call.durationSec)}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {call.user.fullName} · {formatDate(call.calledAt, "dd MMM yyyy HH:mm")}
                  </p>
                  {call.notes ? (
                    <p className="mt-1 text-[13px] text-ink-soft">{call.notes}</p>
                  ) : null}
                  {call.recordingUrl ? (
                    <audio
                      src={call.recordingUrl}
                      controls
                      preload="metadata"
                      className="mt-2 h-9 w-full max-w-md"
                    />
                  ) : null}
                  {call.aiAnalysis?.summary ? (
                    <p className="mt-1.5 text-[13px] text-muted">{call.aiAnalysis.summary}</p>
                  ) : null}
                </div>
              );
            })
          )}
        </ListPanel>
      </PageSection>

      <PageSection
        title="Site visits"
        description="Executive and customer get reminders a day before and 2 hours before."
      >
        <LeadVisits
          leadId={lead.id}
          visits={lead.siteVisits.map((v) => ({
            id: v.id,
            scheduledAt: v.scheduledAt.toISOString(),
            status: v.status,
            feedback: v.feedback,
            userId: v.userId,
            userName: v.user.fullName,
          }))}
          executives={executives}
          viewerId={user.id}
          canSchedule={canUpdateLead(user.role)}
          canManageAll={manager}
          viewerIsAssignee={lead.assignedToId === user.id}
        />
      </PageSection>

      {seller || records.length > 0 ? (
        <PageSection
          title="Holds, quotes & bookings"
          description={
            seller
              ? "Hold a unit while the customer decides, then convert it into a token booking."
              : undefined
          }
        >
          <LeadDeals
            leadId={lead.id}
            projectId={lead.projectId}
            canAct={seller}
            isManager={manager}
            units={units.map((u) => ({
              id: u.id,
              label: `${u.tower.name} · ${u.unitNumber}${u.unitType ? ` · ${u.unitType}` : ""}`,
              status: u.status,
              basePrice: u.basePrice,
              heldForLead: u.status === "ON_HOLD",
            }))}
            records={records}
            approvedSheets={sheets
              .filter((s) => s.status === "APPROVED" && s.unitId)
              .map((s) => ({ id: s.id, unitId: s.unitId!, name: s.name, total: s.total }))}
          />
        </PageSection>
      ) : null}
    </>
  );
}
