"use client";

import { useCallback, useState } from "react";
import { AppShell } from "@/components/patterns/app-shell";
import { CommandSearch } from "@/components/patterns/command-search";
import { navGroupsForAppRole } from "@/lib/nav";
import type { Role } from "@/lib/rbac";
import type { ProjectOption } from "@/components/patterns/project-switcher";

export type CommandSearchItem = {
  id: string;
  label: string;
  href: string;
  group: string;
};

export function AppShellWrapper({
  children,
  user,
  searchItems,
  headerExtra,
  activeProject,
  projects = [],
}: {
  children: React.ReactNode;
  user: { fullName: string; email: string; role: Role };
  searchItems: CommandSearchItem[];
  headerExtra?: React.ReactNode;
  activeProject?: { id: string; name: string } | null;
  projects?: ProjectOption[];
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  const isCaller = user.role === "TELECALLER";

  return (
    <>
      <AppShell
        navGroups={navGroupsForAppRole(user.role)}
        portalLabel="Workspace"
        user={user}
        onOpenSearch={isCaller ? undefined : openSearch}
        headerExtra={isCaller ? undefined : headerExtra}
        activeProject={isCaller ? undefined : activeProject}
        projects={isCaller ? [] : projects}
      >
        {children}
      </AppShell>
      {!isCaller ? (
        <CommandSearch open={searchOpen} onClose={closeSearch} items={searchItems} />
      ) : null}
    </>
  );
}
