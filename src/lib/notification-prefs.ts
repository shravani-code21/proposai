import type { Role } from "@/lib/rbac";

const MANAGERS: Role[] = ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"];
const SELLERS: Role[] = [...MANAGERS, "TELECALLER", "FIELD_SALES", "POST_SALES"];
const INVENTORY: Role[] = [...MANAGERS, "FIELD_SALES", "ACCOUNTS"];

type PrefDef = {
  id: string;
  group: string;
  label: string;
  description: string;
  defaultOn: boolean;
  /** Roles that receive this alert. Omit for everyone. */
  audience?: Role[];
  /** Cannot be switched off (security-critical). */
  locked?: boolean;
  /** Eligible for WhatsApp delivery (time-critical only). */
  whatsapp?: boolean;
};

export const NOTIFICATION_PREFS = [
  {
    id: "lead-assign",
    group: "Leads",
    label: "Leads assigned to you",
    description: "A new or reassigned lead lands in your queue.",
    defaultOn: true,
    audience: SELLERS,
    whatsapp: true,
  },
  {
    id: "lead-unassigned",
    group: "Leads",
    label: "Unassigned leads",
    description: "A lead arrived and no routing rule could place it.",
    defaultOn: true,
    audience: MANAGERS,
  },
  {
    id: "lead-hot",
    group: "Leads",
    label: "Hot leads",
    description: "AI score crosses 75 or a caller tags a possible buyer.",
    defaultOn: true,
    audience: [...MANAGERS, "FIELD_SALES"],
  },
  {
    id: "sla-breach",
    group: "Leads",
    label: "First-call SLA breaches",
    description: "A fresh lead was not contacted within its routing SLA.",
    defaultOn: true,
    audience: [...MANAGERS, "TELECALLER", "FIELD_SALES"],
    whatsapp: true,
  },
  {
    id: "import-done",
    group: "Leads",
    label: "Import finished",
    description: "Summary after a bulk lead import completes.",
    defaultOn: true,
    audience: MANAGERS,
  },
  {
    id: "followup-due",
    group: "Calling",
    label: "Follow-ups due and overdue",
    description: "15 minutes before a callback, and again if it slips by an hour.",
    defaultOn: true,
    audience: SELLERS,
  },
  {
    id: "callsheet-assign",
    group: "Calling",
    label: "Call sheets assigned",
    description: "A manager hands you a new calling sheet.",
    defaultOn: true,
    audience: SELLERS,
  },
  {
    id: "visit-updates",
    group: "Site visits",
    label: "Visit scheduled or changed",
    description: "Visits booked, rescheduled, cancelled, completed or missed.",
    defaultOn: true,
    audience: SELLERS,
  },
  {
    id: "visit-reminder",
    group: "Site visits",
    label: "Visit reminders",
    description: "A day before and 2 hours before, plus a nudge to log feedback.",
    defaultOn: true,
    audience: SELLERS,
    whatsapp: true,
  },
  {
    id: "approvals",
    group: "Inventory",
    label: "Approvals",
    description: "Hold and discount requests to decide, and decisions on yours.",
    defaultOn: true,
    audience: INVENTORY,
  },
  {
    id: "hold-expiry",
    group: "Inventory",
    label: "Hold expiry",
    description: "2 hours before a hold lapses, and when it auto-releases.",
    defaultOn: true,
    audience: INVENTORY,
  },
  {
    id: "booking-updates",
    group: "Bookings",
    label: "Booking updates",
    description: "Token created, booking confirmed or cancelled.",
    defaultOn: true,
    audience: [...INVENTORY, "POST_SALES", "BUYER", "EXTERNAL_CP", "CP_MANAGER"],
  },
  {
    id: "daily-digest",
    group: "Summaries",
    label: "Morning digest",
    description: "9 AM summary of your queue, follow-ups and pending approvals.",
    defaultOn: true,
    audience: [...SELLERS, "ACCOUNTS"],
  },
  {
    id: "integration-alerts",
    group: "Admin",
    label: "Integration failures",
    description: "Portal sync or lead webhook errors.",
    defaultOn: true,
    audience: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    id: "account-security",
    group: "Account",
    label: "Account and security",
    description: "Password changes, role changes and account access.",
    defaultOn: true,
    locked: true,
  },
] as const satisfies readonly PrefDef[];

export type NotificationPrefId = (typeof NOTIFICATION_PREFS)[number]["id"];

export type NotificationPrefMap = Record<NotificationPrefId, boolean>;

export function getPrefDef(id: string): PrefDef | undefined {
  return (NOTIFICATION_PREFS as readonly PrefDef[]).find((p) => p.id === id);
}

export function prefsForRole(role: string | null | undefined): PrefDef[] {
  return (NOTIFICATION_PREFS as readonly PrefDef[]).filter(
    (p) => !p.audience || (role ? p.audience.includes(role as Role) : false),
  );
}

export function defaultNotificationPrefs(): NotificationPrefMap {
  return Object.fromEntries(
    NOTIFICATION_PREFS.map((p) => [p.id, p.defaultOn]),
  ) as NotificationPrefMap;
}

export function parseNotificationPrefs(raw: string | null | undefined): NotificationPrefMap {
  const defaults = defaultNotificationPrefs();
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const pref of NOTIFICATION_PREFS as readonly PrefDef[]) {
      if (pref.locked) continue;
      if (typeof parsed[pref.id] === "boolean") {
        defaults[pref.id as NotificationPrefId] = parsed[pref.id] as boolean;
      }
    }
  } catch {
    /* ignore bad JSON */
  }
  return defaults;
}

export const NOTIFICATION_CHANNELS = [
  { id: "email", label: "Email", description: "Sent to your login email.", defaultOn: true },
  { id: "push", label: "Browser push", description: "On devices where you allowed push.", defaultOn: true },
  {
    id: "whatsapp",
    label: "WhatsApp",
    description: "Only for urgent alerts: new leads, SLA breaches, visit reminders.",
    defaultOn: true,
  },
] as const;

export type NotificationChannelId = (typeof NOTIFICATION_CHANNELS)[number]["id"];

export type NotificationChannelMap = Record<NotificationChannelId, boolean>;

export function parseNotificationChannels(
  raw: string | null | undefined,
): NotificationChannelMap {
  const result = Object.fromEntries(
    NOTIFICATION_CHANNELS.map((c) => [c.id, c.defaultOn]),
  ) as NotificationChannelMap;
  if (!raw) return result;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const c of NOTIFICATION_CHANNELS) {
      if (typeof parsed[c.id] === "boolean") result[c.id] = parsed[c.id] as boolean;
    }
  } catch {
    /* ignore bad JSON */
  }
  return result;
}
