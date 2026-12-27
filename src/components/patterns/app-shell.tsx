"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Building2,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { iconForHref } from "@/lib/nav-icons";
import type { NavGroup } from "@/lib/nav";
import { canAccessApp, roleLabel, type Role } from "@/lib/rbac";
import { NotificationBell } from "@/components/patterns/notification-bell";
import {
  ProjectSwitcher,
  type ProjectOption,
} from "@/components/patterns/project-switcher";

export type NavItem = {
  href: string;
  label: string;
  icon?: React.ReactNode;
};

const COLLAPSE_KEY = "propos_sidebar_collapsed";
const GROUPS_KEY = "propos_sidebar_groups";

function isNavActive(pathname: string, href: string) {
  if (
    href === "/" ||
    href === "/home" ||
    href === "/admin" ||
    href === "/cp" ||
    href === "/buyer" ||
    href === "/projects"
  ) {
    if (href === "/projects") {
      return pathname === "/projects" || (pathname.startsWith("/projects/") && pathname !== "/projects/new");
    }
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({
  groups,
  pathname,
  hiddenGroups,
  toggleGroup,
  onNavigate,
  compact,
}: {
  groups: NavGroup[];
  pathname: string;
  hiddenGroups: Record<string, boolean>;
  toggleGroup: (id: string) => void;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  return (
    <nav className="flex flex-col gap-3 px-2 py-1">
      {groups.map((group) => {
        const collapsedGroup = !compact && Boolean(group.label) && hiddenGroups[group.id];
        return (
          <div key={group.id} className="space-y-1">
            {group.label && !compact ? (
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="flex w-full items-center justify-between px-2.5 py-1 text-left"
              >
                <span className="px-0.5 text-[12px] font-medium text-muted">{group.label}</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-muted/60 transition-transform duration-200",
                    collapsedGroup && "-rotate-90",
                  )}
                />
              </button>
            ) : null}
            {group.label && compact ? (
              <div className="mx-auto my-1 h-px w-7 bg-border" />
            ) : null}
            {!collapsedGroup ? (
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const Icon = iconForHref(item.href);
                  const active = isNavActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      onClick={onNavigate}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-lg px-2 py-2 text-[13px] font-medium transition-colors duration-150",
                        compact && "justify-center px-2",
                        active
                          ? "bg-accent text-white shadow-[0_2px_8px_rgba(37,99,235,0.28)]"
                          : "text-ink-soft hover:bg-[var(--sidebar-hover)]",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors",
                          compact && "h-9 w-9",
                          active
                            ? "text-white"
                            : "text-muted group-hover:text-ink",
                        )}
                      >
                        <Icon className="h-[16px] w-[16px]" strokeWidth={active ? 2.05 : 1.9} />
                      </span>
                      {!compact ? (
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate tracking-[-0.01em]",
                            active && "font-semibold",
                          )}
                        >
                          {item.label}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell({
  children,
  nav,
  navGroups,
  brand = "PropOS",
  portalLabel,
  user,
  onOpenSearch,
  headerExtra,
  activeProject,
  projects = [],
  onboarding,
}: {
  children: React.ReactNode;
  nav?: NavItem[];
  navGroups?: NavGroup[];
  brand?: string;
  portalLabel: string;
  user: { fullName: string; email: string; role: Role; avatarUrl?: string | null };
  onOpenSearch?: () => void;
  headerExtra?: React.ReactNode;
  activeProject?: { id: string; name: string } | null;
  projects?: ProjectOption[];
  onboarding?: { needsPasswordChange: boolean; profileIncomplete: boolean };
}) {
  const pathname = usePathname();
  const confirm = useConfirm();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    const ok = await confirm({
      title: "Sign out of PropOS?",
      description: "You can sign back in anytime with your email and password.",
      confirmLabel: "Sign out",
      variant: "warning",
    });
    if (!ok) return;
    void signOut({ redirect: false }).finally(() => {
      window.location.href = `${window.location.origin}/login`;
    });
  }
  const [collapsed, setCollapsed] = useState(false);
  const [hiddenGroups, setHiddenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    queueMicrotask(() => {
      const saved = window.localStorage.getItem(COLLAPSE_KEY);
      if (saved === "1") setCollapsed(true);
      try {
        const groups = window.localStorage.getItem(GROUPS_KEY);
        if (groups) setHiddenGroups(JSON.parse(groups) as Record<string, boolean>);
      } catch {
        /* ignore */
      }
    });
  }, []);

  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      return next;
    });
  }

  function toggleGroup(id: string) {
    setHiddenGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      window.localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
      return next;
    });
  }

  const groups: NavGroup[] =
    navGroups ?? (nav ? [{ id: "main", label: "", items: nav }] : []);
  const flatItems = groups.flatMap((g) => g.items);
  const hasOverflow = flatItems.length > 5;
  const bottomItems = hasOverflow ? flatItems.slice(0, 4) : flatItems;

  return (
    <div className="flex min-h-dvh bg-bg lg:h-dvh lg:overflow-hidden">
      <aside
        className={cn(
          "relative hidden h-full shrink-0 flex-col overflow-hidden border-r border-[var(--sidebar-border)] bg-sidebar text-sidebar-text shadow-[2px_0_12px_rgba(15,23,42,0.03)] transition-[width] duration-200 ease-out lg:flex",
          collapsed ? "w-[5rem]" : "w-[17.25rem]",
        )}
      >
        <div className="relative z-10 flex items-center justify-between gap-2 px-3 pb-3 pt-4">
          <Link
            href="/"
            className={cn("flex min-w-0 items-center gap-3", collapsed && "mx-auto")}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-ink text-white">
              <Building2 className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-[17px] font-semibold leading-none tracking-tight text-ink">
                  {brand}
                </p>
                <p className="mt-1 truncate text-[12px] text-muted">{portalLabel}</p>
              </div>
            ) : null}
          </Link>
          {!collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-bg hover:text-ink"
              aria-label="Collapse sidebar"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {collapsed ? (
          <div className="relative z-10 flex justify-center border-y border-border py-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink"
              aria-label="Expand sidebar"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="relative z-10 mx-3 h-px bg-border" />
        )}

        {activeProject !== undefined ? (
          <div className={cn("relative z-30 px-2.5 py-3", collapsed && "px-1.5")}>
            <ProjectSwitcher
              activeProject={activeProject}
              projects={projects}
              compact={collapsed}
            />
          </div>
        ) : null}

        <div className="relative z-0 min-h-0 flex-1 overflow-y-auto pb-3 pt-1">
          <NavLinks
            groups={groups}
            pathname={pathname}
            hiddenGroups={hiddenGroups}
            toggleGroup={toggleGroup}
            compact={collapsed}
          />
        </div>

        <div className="relative z-10 shrink-0 border-t border-border bg-sidebar p-2">
          <div
            className={cn(
              "rounded-xl border border-border bg-surface p-2 shadow-[var(--shadow-sm)]",
              collapsed && "px-1.5",
            )}
          >
            {!collapsed ? (
              <div className="flex items-start gap-2.5">
                <UserAvatar name={user.fullName} src={user.avatarUrl} size="sm" className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="truncate text-[13px] font-semibold text-ink">{user.fullName}</p>
                    <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-accent-ink">
                      {roleLabel(user.role)}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-muted">{user.email}</p>
                  {canAccessApp(user.role) &&
                  (onboarding?.profileIncomplete || onboarding?.needsPasswordChange) ? (
                    <Link
                      href={
                        onboarding.needsPasswordChange
                          ? "/settings/security?firstLogin=1"
                          : "/settings/profile"
                      }
                      className="mt-1 inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning hover:underline"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                      {onboarding.needsPasswordChange
                        ? "Update password"
                        : "Profile incomplete"}
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="relative mx-auto w-fit" title={user.fullName}>
                <UserAvatar name={user.fullName} src={user.avatarUrl} size="sm" />
                {onboarding?.profileIncomplete || onboarding?.needsPasswordChange ? (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-warning" />
                ) : null}
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size={collapsed ? "icon" : "sm"}
              className={cn(
                "mt-1.5 h-8 border border-danger/25 bg-danger-bg font-medium text-danger hover:bg-danger/15 hover:text-danger",
                collapsed ? "mx-auto flex" : "w-full justify-start",
              )}
              onClick={() => void handleSignOut()}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              {!collapsed ? "Sign out" : null}
            </Button>
          </div>
        </div>
      </aside>

      <div className="app-canvas flex min-w-0 flex-1 flex-col lg:h-full lg:overflow-y-auto">
        <header className="glass-header sticky top-0 z-40 flex min-h-14 shrink-0 items-center gap-2.5 border-b border-border/80 bg-surface/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:gap-3 sm:px-6 lg:border-b-0 lg:bg-transparent lg:backdrop-blur-none">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Link href="/" className="flex min-w-0 items-center gap-2 lg:hidden">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
              <Building2 className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="truncate text-[15px] font-semibold tracking-tight text-ink">
              {brand}
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {headerExtra}
            <NotificationBell inboxHref={canAccessApp(user.role) ? "/notifications" : undefined} />
            {onOpenSearch ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 w-10 px-0 font-medium text-muted sm:h-9 sm:w-auto sm:min-w-[9.5rem] sm:justify-start sm:px-3"
                onClick={onOpenSearch}
                aria-label="Search"
              >
                <Search className="h-4 w-4 shrink-0 text-muted sm:h-3.5 sm:w-3.5" />
                <span className="hidden flex-1 text-left sm:inline">Search</span>
                <kbd className="ml-auto hidden rounded-md border border-border bg-bg px-1.5 py-0.5 text-[10px] font-normal text-muted md:inline">
                  ⌘K
                </kbd>
              </Button>
            ) : null}
          </div>
        </header>

        <main
          key={pathname}
          className="animate-fade-in w-full min-w-0 flex-1 px-3.5 py-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-8 lg:pb-8"
        >
          {canAccessApp(user.role) &&
          (onboarding?.needsPasswordChange || onboarding?.profileIncomplete) &&
          !pathname.startsWith("/settings/security") &&
          !pathname.startsWith("/settings/profile") ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-bg px-4 py-2.5 text-[13px] text-ink">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-warning" />
                <span>
                  {onboarding.needsPasswordChange
                    ? "Action required: Your password was set by an admin. Please update it now."
                    : "Your profile is incomplete. Confirm your phone number to finish setup."}
                </span>
              </div>
              <Link
                href={
                  onboarding.needsPasswordChange
                    ? "/settings/security?firstLogin=1"
                    : "/settings/profile"
                }
                className="shrink-0 rounded-lg bg-warning px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
              >
                {onboarding.needsPasswordChange ? "Update password" : "Complete profile"}
              </Link>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      {bottomItems.length > 0 ? (
        <nav
          aria-label="Quick navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border/90 bg-surface/95 px-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.08)] backdrop-blur-lg lg:hidden"
        >
          <div
            className="grid items-stretch"
            style={{
              gridTemplateColumns: `repeat(${bottomItems.length + (hasOverflow ? 1 : 0)}, minmax(0, 1fr))`,
            }}
          >
            {bottomItems.map((item) => {
              const Icon = iconForHref(item.href);
              const active = isNavActive(pathname, item.href);
              const shortLabel =
                item.label === "Call sheets"
                  ? "Sheets"
                  : item.label === "Assign work"
                    ? "Assign"
                    : item.label;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium transition-all duration-150 active:scale-95",
                    active ? "font-semibold text-accent" : "text-muted hover:text-ink",
                  )}
                >
                  {active ? (
                    <span className="absolute top-0 h-[2.5px] w-8 rounded-full bg-accent" />
                  ) : null}
                  <span
                    className={cn(
                      "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                      active && "bg-accent-soft text-accent",
                    )}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.85} />
                  </span>
                  <span className="max-w-full truncate">{shortLabel}</span>
                </Link>
              );
            })}
            {hasOverflow ? (
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium text-muted transition-all duration-150 hover:text-ink active:scale-95"
              >
                <span className="relative flex h-7 w-11 items-center justify-center rounded-full">
                  <Menu className="h-[19px] w-[19px]" strokeWidth={1.85} />
                  {onboarding?.profileIncomplete || onboarding?.needsPasswordChange ? (
                    <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full border border-surface bg-warning" />
                  ) : null}
                </span>
                <span>More</span>
              </button>
            ) : null}
          </div>
        </nav>
      ) : null}

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          />
          <aside className="relative z-10 flex h-full w-[18.5rem] max-w-[85vw] flex-col border-r border-border bg-sidebar pb-[env(safe-area-inset-bottom)] text-sidebar-text shadow-xl">
            <div className="flex items-center justify-between gap-2 px-4 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
                  <Building2 className="h-4 w-4" />
                </span>
                <p className="truncate font-display text-lg text-ink">{brand}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted hover:bg-bg hover:text-ink"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {activeProject !== undefined ? (
              <div className="relative z-30 px-3 pb-3">
                <ProjectSwitcher activeProject={activeProject} projects={projects} />
              </div>
            ) : null}
            <div className="relative z-0 min-h-0 flex-1 overflow-y-auto">
              <NavLinks
                groups={groups}
                pathname={pathname}
                hiddenGroups={hiddenGroups}
                toggleGroup={toggleGroup}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
            <div className="relative z-10 shrink-0 border-t border-border bg-sidebar p-2.5">
              <div className="rounded-xl border border-border bg-surface p-3 shadow-[var(--shadow-sm)]">
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={user.fullName} src={user.avatarUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{user.fullName}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-accent">{roleLabel(user.role)}</p>
                  </div>
                </div>
                {canAccessApp(user.role) ? (
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                    <Link
                      href="/settings/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex h-9 items-center justify-center gap-1 rounded-lg border border-border bg-bg/70 text-xs font-medium text-ink transition-colors active:bg-bg-elevated"
                    >
                      Profile
                      {onboarding?.profileIncomplete ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                      ) : null}
                    </Link>
                    <Link
                      href="/settings/security"
                      onClick={() => setMobileOpen(false)}
                      className="flex h-9 items-center justify-center gap-1 rounded-lg border border-border bg-bg/70 text-xs font-medium text-ink transition-colors active:bg-bg-elevated"
                    >
                      Security
                      {onboarding?.needsPasswordChange ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                      ) : null}
                    </Link>
                  </div>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-2 h-9 w-full justify-start border border-danger/25 bg-danger-bg font-medium text-danger hover:bg-danger/15 hover:text-danger"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
