import { PageHeader } from "@/components/patterns/page-header";
import { PageSection } from "@/components/patterns/section";
import { requireAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/db";
import { parseUserPrefs } from "@/lib/user-prefs";
import { SettingsTabs } from "../_components/settings-tabs";
import { PreferencesForm } from "./preferences-form";

export default async function PreferencesSettingsPage() {
  const { user } = await requireAppSession();

  const [dbUser, projects] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { preferences: true },
    }),
    prisma.project.findMany({
      where: { tenantId: user.tenantId, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, city: true },
    }),
  ]);

  const initial = parseUserPrefs(dbUser?.preferences);
  const validProjectIds = new Set(projects.map((p) => p.id));
  if (initial.defaultProjectId && !validProjectIds.has(initial.defaultProjectId)) {
    initial.defaultProjectId = null;
  }

  return (
    <>
      <PageHeader
        title="Preferences"
        description="Customize your calling workflow, default project, and display density."
      />

      <SettingsTabs role={user.role} />

      <PageSection title="Work & calling preferences">
        <PreferencesForm initial={initial} projects={projects} />
      </PageSection>
    </>
  );
}
