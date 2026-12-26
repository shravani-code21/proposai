import type { NavItem } from "@/components/patterns/app-shell";
import type { Role } from "@/lib/rbac";
import { isSuperAdmin } from "@/lib/rbac";

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

type NavRule = NavItem & { roles?: Role[]; group: string };

const ALL_APP: Role[] = [
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
  "TELECALLER",
  "FIELD_SALES",
  "CP_MANAGER",
  "POST_SALES",
  "ACCOUNTS",
  "SITE_ENGINEER",
];

const APP_NAV_RULES: NavRule[] = [
  { href: "/home", label: "Home", roles: ALL_APP, group: "Overview" },
  { href: "/projects", label: "Projects", roles: ALL_APP.filter((r) => r !== "TELECALLER"), group: "Overview" },
  {
    href: "/projects/new",
    label: "Add project",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Overview",
  },
  {
    href: "/call-sheets",
    label: "Call sheets",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "TELECALLER",
    ],
    group: "Calling",
  },
  {
    href: "/whatsapp",
    label: "WhatsApp",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "TELECALLER",
      "FIELD_SALES",
      "POST_SALES",
    ],
    group: "Calling",
  },
  {
    href: "/assign",
    label: "Assign work",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Calling",
  },
  {
    href: "/leads",
    label: "Leads",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "TELECALLER",
      "FIELD_SALES",
      "CP_MANAGER",
    ],
    group: "Pipeline",
  },
  {
    href: "/contacts",
    label: "Contacts",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "FIELD_SALES",
      "POST_SALES",
    ],
    group: "Pipeline",
  },
  {
    href: "/calls",
    label: "Call log",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
    ],
    group: "Calling",
  },
  {
    href: "/follow-ups",
    label: "Follow-ups",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "TELECALLER",
      "FIELD_SALES",
    ],
    group: "Calling",
  },
  {
    href: "/faqs",
    label: "FAQs",
    roles: ALL_APP,
    group: "Calling",
  },
  {
    href: "/site-visits",
    label: "Site visits",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "FIELD_SALES",
      "SITE_ENGINEER",
    ],
    group: "Field",
  },
  {
    href: "/cost-sheets",
    label: "Cost sheets",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "FIELD_SALES",
    ],
    group: "Field",
  },
  {
    href: "/approvals",
    label: "Approvals",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Field",
  },
  {
    href: "/bookings",
    label: "Bookings",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "FIELD_SALES",
      "POST_SALES",
      "ACCOUNTS",
    ],
    group: "Closing",
  },
  {
    href: "/channel-partners",
    label: "Partners",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "CP_MANAGER"],
    group: "Closing",
  },
  {
    href: "/reports",
    label: "Reports",
    roles: [
      "SUPER_ADMIN",
      "DIRECTOR",
      "PROJECT_HEAD",
      "SALES_MANAGER",
      "ACCOUNTS",
    ],
    group: "Closing",
  },
  { href: "/settings/profile", label: "Settings", roles: ALL_APP, group: "Account" },
  {
    href: "/admin",
    label: "Admin",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER", "ACCOUNTS"],
    group: "Control",
  },
];

const ADMIN_NAV_RULES: NavRule[] = [
  {
    href: "/admin",
    label: "Command center",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER", "ACCOUNTS"],
    group: "Control",
  },
  {
    href: "/admin/projects",
    label: "Projects",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Setup",
  },
  {
    href: "/admin/call-sheets",
    label: "Call sheets",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Setup",
  },
  {
    href: "/assign",
    label: "Assign work",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Setup",
  },
  {
    href: "/admin/team-calling",
    label: "Team calling",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Insights",
  },
  {
    href: "/admin/users",
    label: "Users & roles",
    roles: ["SUPER_ADMIN", "DIRECTOR"],
    group: "Setup",
  },
  {
    href: "/admin/imports",
    label: "Bulk import",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Setup",
  },
  {
    href: "/admin/routing",
    label: "Routing & SLA",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Ops",
  },
  {
    href: "/admin/integrations",
    label: "Integrations",
    roles: ["SUPER_ADMIN", "DIRECTOR"],
    group: "Ops",
  },
  {
    href: "/admin/whatsapp",
    label: "WhatsApp link",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Ops",
  },
  {
    href: "/admin/audit",
    label: "Audit log",
    roles: ["SUPER_ADMIN", "DIRECTOR"],
    group: "Ops",
  },
  {
    href: "/admin/leaderboards",
    label: "Leaderboards",
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    group: "Insights",
  },
  {
    href: "/admin/workspace",
    label: "Workspace",
    roles: ["SUPER_ADMIN", "DIRECTOR"],
    group: "Insights",
  },
  { href: "/home", label: "Sales workspace", roles: ["SUPER_ADMIN", "DIRECTOR"], group: "Control" },
];

export const cpNav: NavItem[] = [
  { href: "/cp", label: "Home" },
  { href: "/cp/leads", label: "My leads" },
  { href: "/cp/payouts", label: "Payouts" },
  { href: "/cp/collateral", label: "Collateral" },
  { href: "/cp/settings", label: "Settings" },
];

export const buyerNav: NavItem[] = [
  { href: "/buyer", label: "Home" },
  { href: "/buyer/booking", label: "Booking" },
  { href: "/buyer/construction", label: "Construction" },
  { href: "/buyer/snagging", label: "Snagging" },
  { href: "/buyer/settings", label: "Settings" },
];

const GROUP_ORDER = ["Overview", "Calling", "Pipeline", "Field", "Closing", "Account", "Control", "Setup", "Ops", "Insights"];

function filterRules(rules: NavRule[], role: Role): NavRule[] {
  return rules.filter(
    (item) => !item.roles || item.roles.includes(role) || isSuperAdmin(role),
  );
}

export function navGroupsForAppRole(role: Role): NavGroup[] {
  const rules = filterRules(APP_NAV_RULES, role);
  if (role === "TELECALLER") {
    return [
      {
        id: "caller",
        label: "",
        items: rules.map(({ href, label: itemLabel, icon }) => ({
          href,
          label: itemLabel,
          icon,
        })),
      },
    ];
  }
  return GROUP_ORDER.map((label) => ({
    id: label.toLowerCase(),
    label,
    items: rules
      .filter((r) => r.group === label)
      .map(({ href, label: itemLabel, icon }) => ({ href, label: itemLabel, icon })),
  })).filter((g) => g.items.length > 0);
}

export function navGroupsForAdminRole(role: Role): NavGroup[] {
  const rules = filterRules(ADMIN_NAV_RULES, role);
  return GROUP_ORDER.map((label) => ({
    id: label.toLowerCase(),
    label,
    items: rules
      .filter((r) => r.group === label)
      .map(({ href, label: itemLabel, icon }) => ({ href, label: itemLabel, icon })),
  })).filter((g) => g.items.length > 0);
}

export function navForAppRole(role: Role): NavItem[] {
  return navGroupsForAppRole(role).flatMap((g) => g.items);
}

export function navForAdminRole(role: Role): NavItem[] {
  return navGroupsForAdminRole(role).flatMap((g) => g.items);
}

export function homeForRole(role: Role): string {
  if (role === "BUYER") return "/buyer";
  if (role === "EXTERNAL_CP") return "/cp";
  return "/home";
}
