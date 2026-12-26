"use client";

import { AppShell } from "@/components/patterns/app-shell";
import { navGroupsForAdminRole } from "@/lib/nav";
import type { Role } from "@/lib/rbac";

export function AdminShellWrapper({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { fullName: string; email: string; role: Role };
}) {
  return (
    <AppShell
      navGroups={navGroupsForAdminRole(user.role)}
      portalLabel="Admin"
      user={user}
    >
      {children}
    </AppShell>
  );
}
