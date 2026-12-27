"use client";

import { AppShell } from "@/components/patterns/app-shell";
import { navGroupsForAdminRole } from "@/lib/nav";
import type { Role } from "@/lib/rbac";

export function AdminShellWrapper({
  children,
  user,
  onboarding,
}: {
  children: React.ReactNode;
  user: { fullName: string; email: string; role: Role; avatarUrl?: string | null };
  onboarding?: { needsPasswordChange: boolean; profileIncomplete: boolean };
}) {
  return (
    <AppShell
      navGroups={navGroupsForAdminRole(user.role)}
      portalLabel="Admin"
      user={user}
      onboarding={onboarding}
    >
      {children}
    </AppShell>
  );
}
