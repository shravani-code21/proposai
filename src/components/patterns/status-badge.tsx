import { Badge } from "@/components/ui/badge";

type Tone = "success" | "warning" | "neutral" | "info" | "danger" | "accent";

const UNIT_TONES: Record<string, Tone> = {
  AVAILABLE: "success",
  ON_HOLD: "warning",
  BLOCKED: "neutral",
  TOKEN_PENDING: "info",
  BOOKED: "danger",
  CANCELLED: "accent",
};

const LEAD_TONES: Record<string, Tone> = {
  NEW: "info",
  CONTACTED: "accent",
  QUALIFIED: "success",
  SITE_VISIT: "warning",
  NEGOTIATION: "warning",
  TOKEN: "accent",
  BOOKED: "success",
  LOST: "danger",
  ON_HOLD: "neutral",
};

const GENERIC: Record<string, Tone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  ACTIVE: "success",
  EXPIRED: "neutral",
  COMPLETED: "success",
  SCHEDULED: "info",
  RESCHEDULED: "info",
  NO_SHOW: "danger",
  CANCELLED: "danger",
  PENDING_APPROVAL: "warning",
  RELEASED: "neutral",
  CONVERTED: "accent",
  DRAFT: "neutral",
  TOKEN_PENDING: "info",
  BOOKED: "success",
  INACTIVE: "neutral",
  HOT: "danger",
  WARM: "warning",
  COLD: "neutral",
};

function labelize(value: string) {
  return value.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function StatusBadge({
  status,
  kind = "generic",
}: {
  status: string;
  kind?: "unit" | "lead" | "generic";
}) {
  const map = kind === "unit" ? UNIT_TONES : kind === "lead" ? LEAD_TONES : GENERIC;
  const tone = map[status] ?? "neutral";
  return (
    <Badge tone={tone} dot>
      {labelize(status)}
    </Badge>
  );
}
