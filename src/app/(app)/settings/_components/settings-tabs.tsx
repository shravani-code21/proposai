"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type TabItem = {
  href: string;
  label: string;
};

const BASE_TABS: TabItem[] = [
  { href: "/settings/profile", label: "Profile" },
  { href: "/settings/security", label: "Security" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/settings/preferences", label: "Preferences" },
];

export function SettingsTabs({
  role,
  isAdmin,
}: {
  role?: string;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const showWorkspace = isAdmin ?? (role === "SUPER_ADMIN" || role === "DIRECTOR");
  const isCaller = role === "TELECALLER";

  const visibleBase = isCaller
    ? BASE_TABS.filter((t) => t.href !== "/settings/preferences")
    : BASE_TABS;

  const tabs = showWorkspace
    ? [...visibleBase, { href: "/admin/workspace", label: "Workspace" }]
    : visibleBase;

  return (
    <nav
      aria-label="Settings sections"
      className="no-scrollbar mb-5 flex items-center gap-1 overflow-x-auto border-b border-border sm:mb-8"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative -mb-px shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[14px] transition-colors",
              active
                ? "border-accent font-medium text-ink"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
