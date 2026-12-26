import type { Role } from "@/lib/rbac";
import type { DeskAction } from "./today-desk";

type TodayCounts = {
  followUpsDue: number;
  overdueFollowUps: number;
  visitsToday: number;
  pendingHolds: number;
  pendingDiscounts: number;
  tokensPending: number;
  bookedCount: number;
};

export function deskDescription(role: Role): string {
  if (role === "TELECALLER") {
    return "Your calling desk. Callbacks first, then the names still waiting on a sheet.";
  }
  if (role === "FIELD_SALES") {
    return "Your gallery desk. Who is coming in today, and which leads can still close.";
  }
  if (role === "ACCOUNTS") {
    return "Your closure desk. Tokens waiting, files confirmed, and what is still open.";
  }
  if (role === "POST_SALES") {
    return "Your customer desk. Closures that still need a person after the token.";
  }
  if (role === "SITE_ENGINEER") {
    return "Site desk. Visits today, and which homes are free, held, or closed.";
  }
  if (role === "CP_MANAGER") {
    return "Partner desk. Referrals in, follow-up still open, and which buyers closed.";
  }
  return "Morning briefing. Leads in, follow-ups due, and closures on the board.";
}

export function deskPrimaryAction(role: Role): { href: string; label: string } {
  if (role === "TELECALLER") return { href: "/call-sheets", label: "Start calling" };
  if (role === "FIELD_SALES") return { href: "/site-visits", label: "Today’s visits" };
  if (role === "ACCOUNTS") return { href: "/bookings", label: "Open closures" };
  if (role === "POST_SALES") return { href: "/bookings", label: "Service bookings" };
  if (role === "SITE_ENGINEER") return { href: "/projects", label: "Open inventory" };
  if (role === "CP_MANAGER") return { href: "/leads", label: "Partner leads" };
  return { href: "/assign", label: "Assign today’s work" };
}

export function deskActions(
  role: Role,
  today: TodayCounts,
  extra?: {
    callsToday?: number;
    assignedToday?: number;
    carryoverPending?: number;
    followUpsPending?: number;
    closedToday?: number;
    closureRate?: number;
  },
): DeskAction[] {
  const callsToday = extra?.callsToday ?? 0;

  if (role === "TELECALLER") {
    const assignedToday = extra?.assignedToday ?? 0;
    const carryoverPending = extra?.carryoverPending ?? 0;
    const followUpsPending = extra?.followUpsPending ?? today.followUpsDue + today.overdueFollowUps;
    const closedToday = extra?.closedToday ?? 0;
    const closureRate = extra?.closureRate ?? 0;

    return [
      {
        label: "Assigned today",
        value: String(assignedToday),
        href: "/call-sheets?date=today",
        hint: "Sheet items & leads allotted today",
      },
      {
        label: "Pending from yesterday",
        value: String(carryoverPending),
        href: "/call-sheets?date=yesterday",
        hint: carryoverPending > 0 ? "Carryover numbers still waiting" : "No carryover backlog",
        tone: carryoverPending > 0 ? (carryoverPending >= 10 ? "danger" : "warn") : "default",
        badge: carryoverPending > 0 ? "Carryover" : undefined,
      },
      {
        label: "Follow-ups pending",
        value: String(followUpsPending),
        href: "/follow-ups",
        hint: "Callbacks due today or overdue",
        tone: followUpsPending > 0 ? "warn" : "default",
      },
      {
        label: "Closed today",
        value: String(closedToday),
        href: "/calls",
        hint: `${closureRate}% closure rate · ${callsToday} calls logged`,
      },
    ];
  }

  if (role === "FIELD_SALES") {
    return [
      {
        label: "Visits today",
        value: String(today.visitsToday),
        href: "/site-visits",
        hint: "Walk-ins and scheduled gallery slots",
        tone: today.visitsToday > 0 ? "warn" : "default",
      },
      {
        label: "Overdue follow-ups",
        value: String(today.overdueFollowUps),
        href: "/follow-ups",
        hint: "Buyers who went quiet after the visit",
        tone: today.overdueFollowUps > 0 ? "danger" : "default",
      },
      {
        label: "Tokens waiting",
        value: String(today.tokensPending),
        href: "/bookings",
        hint: "Homes reserved, booking not confirmed",
      },
      {
        label: "Closed bookings",
        value: String(today.bookedCount),
        href: "/bookings",
        hint: "Deals already confirmed",
      },
    ];
  }

  if (role === "ACCOUNTS" || role === "POST_SALES") {
    return [
      {
        label: "Tokens to confirm",
        value: String(today.tokensPending),
        href: "/bookings",
        hint: "Reserved homes still waiting to close",
        tone: today.tokensPending > 0 ? "warn" : "default",
      },
      {
        label: "Closed bookings",
        value: String(today.bookedCount),
        href: "/bookings",
        hint: "Files already confirmed",
      },
      {
        label: "Overdue follow-ups",
        value: String(today.overdueFollowUps),
        href: role === "POST_SALES" ? "/contacts" : "/bookings",
        hint: "People still waiting on a call back",
        tone: today.overdueFollowUps > 0 ? "danger" : "default",
      },
      {
        label: role === "ACCOUNTS" ? "Closure reports" : "Booking file",
        value: "Open",
        href: role === "ACCOUNTS" ? "/reports" : "/bookings",
        hint: role === "ACCOUNTS" ? "Leads, follow-ups, and closures" : "The file after the token is confirmed",
      },
    ];
  }

  if (role === "SITE_ENGINEER") {
    return [
      {
        label: "Visits today",
        value: String(today.visitsToday),
        href: "/site-visits",
        hint: "People coming to site",
      },
      {
        label: "Units on hold",
        value: String(today.pendingHolds),
        href: "/projects",
        hint: "Inventory blocked from a fresh sale",
      },
      {
        label: "Tokens pending",
        value: String(today.tokensPending),
        href: "/projects",
        hint: "Homes reserved, not yet booked",
      },
      {
        label: "Closed bookings",
        value: String(today.bookedCount),
        href: "/projects",
        hint: "Homes already sold",
      },
    ];
  }

  return [
    {
      label: "Overdue follow-ups",
      value: String(today.overdueFollowUps),
      href: "/follow-ups",
      hint: "Leads the team promised to call",
      tone: today.overdueFollowUps > 0 ? "danger" : "default",
    },
    {
      label: "Follow-ups due today",
      value: String(today.followUpsDue),
      href: "/follow-ups",
      hint: "Callbacks the team should finish today",
      tone: today.followUpsDue > 0 ? "warn" : "default",
    },
    {
      label: "Tokens to confirm",
      value: String(today.tokensPending),
      href: "/bookings",
      hint: "Reservations waiting to close",
      tone: today.tokensPending > 0 ? "warn" : "default",
    },
    {
      label: "Closed bookings",
      value: String(today.bookedCount),
      href: "/bookings",
      hint: "Deals already confirmed",
    },
  ];
}
