export const ROLES = [
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
  "TELECALLER",
  "FIELD_SALES",
  "CP_MANAGER",
  "EXTERNAL_CP",
  "POST_SALES",
  "ACCOUNTS",
  "SITE_ENGINEER",
  "BUYER",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  DIRECTOR: "Director",
  PROJECT_HEAD: "Project Head",
  SALES_MANAGER: "Sales Manager",
  TELECALLER: "Telecaller",
  FIELD_SALES: "Field Sales",
  CP_MANAGER: "CP Manager",
  EXTERNAL_CP: "Channel Partner",
  POST_SALES: "Post-Sales",
  ACCOUNTS: "Accounts",
  SITE_ENGINEER: "Site Engineer",
  BUYER: "Buyer",
};

const EXPORT_ROLES: ReadonlySet<Role> = new Set([
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
  "ACCOUNTS",
]);

const UNMASKED_PHONE_ROLES: ReadonlySet<Role> = new Set([
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
  "FIELD_SALES",
  "POST_SALES",
  "ACCOUNTS",
  "CP_MANAGER",
]);

const ADMIN_ROLES: ReadonlySet<Role> = new Set([
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
  "ACCOUNTS",
]);

const APP_ROLES: ReadonlySet<Role> = new Set([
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
]);

export const CP_ROLES: ReadonlySet<Role> = new Set([
  "SUPER_ADMIN",
  "CP_MANAGER",
  "EXTERNAL_CP",
]);

const BUYER_ROLES: ReadonlySet<Role> = new Set(["BUYER"]);

/** Who can manually update lead stage / notes / follow-up */
const LEAD_UPDATE_ROLES: ReadonlySet<Role> = new Set([
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
  "TELECALLER",
  "FIELD_SALES",
  "POST_SALES",
]);

const PROJECT_SWITCH_ROLES: ReadonlySet<Role> = new Set([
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
]);

const CREATE_PROJECT_ROLES: ReadonlySet<Role> = new Set([
  "SUPER_ADMIN",
  "DIRECTOR",
  "PROJECT_HEAD",
  "SALES_MANAGER",
]);

/** Roles that receive escalations (unassigned leads, SLA breaches, approvals). */
export const MANAGER_ROLES: Role[] = ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"];

const SELL_ROLES: ReadonlySet<Role> = new Set([...MANAGER_ROLES, "FIELD_SALES"]);
const DISCOUNT_APPROVER_ROLES: ReadonlySet<Role> = new Set(["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD"]);
const USER_ADMIN_ROLES: ReadonlySet<Role> = new Set(["SUPER_ADMIN", "DIRECTOR"]);

export function isRole(value: string | null | undefined): value is Role {
  return ROLES.includes(value as Role);
}

export function isSuperAdmin(role: Role | string | null | undefined): boolean {
  return role === "SUPER_ADMIN";
}

export function canExport(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role) || (isRole(role) && EXPORT_ROLES.has(role));
}

export function canViewUnmaskedPhone(
  role: Role | string | null | undefined,
): boolean {
  return isSuperAdmin(role) || (isRole(role) && UNMASKED_PHONE_ROLES.has(role));
}

export function canAccessAdmin(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role) || (isRole(role) && ADMIN_ROLES.has(role));
}

export function canAccessApp(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role) || (isRole(role) && APP_ROLES.has(role));
}

export function canAccessCp(role: Role | string | null | undefined): boolean {
  return isRole(role) && (role === "EXTERNAL_CP" || role === "CP_MANAGER");
}

/** Super admin may open any portal without being locked into one. */
export function canBrowseAllPortals(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role);
}

export function canAccessBuyer(role: Role | string | null | undefined): boolean {
  return isRole(role) && BUYER_ROLES.has(role);
}

export function canUpdateLead(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role) || (isRole(role) && LEAD_UPDATE_ROLES.has(role));
}

export function canSwitchProject(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role) || (isRole(role) && PROJECT_SWITCH_ROLES.has(role));
}

export function canCreateProject(role: Role | string | null | undefined): boolean {
  return isSuperAdmin(role) || (isRole(role) && CREATE_PROJECT_ROLES.has(role));
}

/** Hold units, draft cost sheets and raise bookings. */
export function canSellUnits(role: Role | string | null | undefined): boolean {
  return isRole(role) && SELL_ROLES.has(role);
}

/** Approve holds and confirm or cancel bookings. */
export function isManagerRole(role: Role | string | null | undefined): boolean {
  return isRole(role) && MANAGER_ROLES.includes(role);
}

export function canApproveDiscount(role: Role | string | null | undefined): boolean {
  return isRole(role) && DISCOUNT_APPROVER_ROLES.has(role);
}

export function canManageUsers(role: Role | string | null | undefined): boolean {
  return isRole(role) && USER_ADMIN_ROLES.has(role);
}

export function roleLabel(role: Role | string | null | undefined): string {
  if (!isRole(role)) return "User";
  return ROLE_LABELS[role];
}

/** Mask all but last 4 digits for display. */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  const visible = digits.slice(-4);
  return `******${visible}`;
}
