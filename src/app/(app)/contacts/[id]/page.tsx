import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { DetailGrid, ListPanel, PageSection } from "@/components/patterns/section";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { canViewUnmaskedPhone, maskPhone } from "@/lib/rbac";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireAppSession();

  const contact = await prisma.contact.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      projectLeads: {
        orderBy: { updatedAt: "desc" },
        include: { project: true, assignedTo: true },
      },
    },
  });

  if (!contact) notFound();

  const phone = canViewUnmaskedPhone(user.role)
    ? contact.phone
    : maskPhone(contact.phone);

  return (
    <>
      <PageHeader
        title={contact.fullName}
        description="Contact profile and project leads"
        actions={
          <Link
            href="/contacts"
            className="text-[13px] font-medium text-muted transition-colors hover:text-ink"
          >
            Contacts
          </Link>
        }
      />

      <PageSection title="Details">
        <ListPanel className="p-5 sm:p-6">
          <DetailGrid
            items={[
              { label: "Phone", value: phone },
              { label: "Email", value: contact.email ?? "—" },
              { label: "City", value: contact.city ?? "—" },
              { label: "Source", value: contact.source ?? "—" },
            ]}
          />
        </ListPanel>
      </PageSection>

      <PageSection title="Project leads">
        <ListPanel>
          {contact.projectLeads.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">No project leads yet.</p>
          ) : (
            contact.projectLeads.map((lead, i) => (
              <Link
                key={lead.id}
                href={`/leads/${lead.id}`}
                className={`flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-bg/80 ${
                  i > 0 ? "border-t border-border" : ""
                }`}
              >
                <span className="min-w-[140px] font-medium text-ink">{lead.project.name}</span>
                <StatusBadge status={lead.stage} kind="lead" />
                <span className="text-[13px] text-muted">
                  {lead.assignedTo?.fullName ?? "Unassigned"}
                </span>
                <span className="ml-auto text-[12px] tabular-nums text-muted">
                  {formatDate(lead.updatedAt)}
                </span>
              </Link>
            ))
          )}
        </ListPanel>
      </PageSection>
    </>
  );
}
