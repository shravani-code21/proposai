import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAppSession } from "@/lib/app-session";
import { getActiveProjectId } from "@/lib/project-context";
import { canCreateProject } from "@/lib/rbac";
import { extractAvatarFromPrefs } from "@/lib/avatar";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { AppShellWrapper } from "./app-shell-wrapper";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAppSession();
  const activeProjectId = await getActiveProjectId();

  const isCaller = user.role === "TELECALLER";
  const [leads, units, bookings, activeProject, projects, currentDbUser] = await Promise.all([
    isCaller
      ? Promise.resolve([])
      : prisma.projectLead.findMany({
          where: {
            tenantId: user.tenantId,
            ...(activeProjectId ? { projectId: activeProjectId } : {}),
          },
          take: 30,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            contact: { select: { fullName: true } },
            project: { select: { name: true } },
          },
        }),
    isCaller
      ? Promise.resolve([])
      : prisma.unit.findMany({
          take: 30,
          orderBy: { updatedAt: "desc" },
          where: {
            tower: {
              project: {
                tenantId: user.tenantId ?? undefined,
                ...(activeProjectId ? { id: activeProjectId } : {}),
              },
            },
          },
          select: {
            id: true,
            unitNumber: true,
            tower: {
              select: {
                name: true,
                projectId: true,
                project: { select: { name: true } },
              },
            },
          },
        }),
    isCaller
      ? Promise.resolve([])
      : prisma.booking.findMany({
          where: {
            tenantId: user.tenantId,
            ...(activeProjectId ? { projectId: activeProjectId } : {}),
          },
          take: 30,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            tokenNumber: true,
            contact: { select: { fullName: true } },
            unit: { select: { unitNumber: true } },
          },
        }),
    !isCaller && activeProjectId
      ? prisma.project.findFirst({
          where: { id: activeProjectId, tenantId: user.tenantId ?? undefined },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
    isCaller
      ? Promise.resolve([])
      : prisma.project.findMany({
          where: { tenantId: user.tenantId ?? undefined, status: "ACTIVE" },
          orderBy: { name: "asc" },
          select: { id: true, name: true, city: true },
        }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordChangedAt: true, profileEditedAt: true, phone: true, preferences: true },
    }),
  ]);

  const avatarUrl = extractAvatarFromPrefs(currentDbUser?.preferences);
  const onboarding = {
    needsPasswordChange: !currentDbUser?.passwordChangedAt,
    profileIncomplete: !currentDbUser?.phone || !currentDbUser?.profileEditedAt,
  };

  const searchItems = [
    ...(canCreateProject(user.role)
      ? [
          {
            id: "add-project",
            label: "Add project",
            href: "/projects/new",
            group: "Projects",
          },
        ]
      : []),
    ...(isManagerOpsRole(user.role)
      ? [
          {
            id: "assign-work",
            label: "Assign work",
            href: "/assign",
            group: "Calling",
          },
        ]
      : []),
    ...leads.map((l) => ({
      id: `lead-${l.id}`,
      label: `${l.contact.fullName} — ${l.project.name}`,
      href: `/leads/${l.id}`,
      group: "Leads",
    })),
    ...units.map((u) => ({
      id: `unit-${u.id}`,
      label: `${u.tower.project.name} · ${u.tower.name} ${u.unitNumber}`,
      href: `/projects/${u.tower.projectId}/units/${u.id}`,
      group: "Units",
    })),
    ...bookings.map((b) => ({
      id: `booking-${b.id}`,
      label: `${b.contact.fullName} — ${b.tokenNumber ?? b.unit.unitNumber}`,
      href: `/bookings`,
      group: "Bookings",
    })),
  ];

  const headerExtra = (
    <Link
      href="/projects"
      className="hidden max-w-[180px] truncate rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent/30 hover:bg-accent-soft hover:text-accent-ink sm:inline-block lg:hidden"
      title="Switch project"
    >
      {activeProject?.name ?? "All projects"}
    </Link>
  );

  return (
    <AppShellWrapper
      user={{
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        avatarUrl,
      }}
      searchItems={searchItems}
      headerExtra={headerExtra}
      activeProject={activeProject}
      projects={projects}
      onboarding={onboarding}
    >
      {children}
    </AppShellWrapper>
  );
}
