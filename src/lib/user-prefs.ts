export type DialMode = "auto" | "exotel" | "tel";
export type DefaultFollowUp = "2h" | "tomorrow" | "2d" | "none";

export type UserPreferences = {
  dialMode: DialMode;
  defaultFollowUp: DefaultFollowUp;
  defaultProjectId: string | null;
  timezone: string;
  compactTables: boolean;
};

const DIAL_MODES: readonly DialMode[] = ["auto", "exotel", "tel"];
const FOLLOW_UPS: readonly DefaultFollowUp[] = ["2h", "tomorrow", "2d", "none"];

export function defaultUserPrefs(): UserPreferences {
  return {
    dialMode: "auto",
    defaultFollowUp: "tomorrow",
    defaultProjectId: null,
    timezone: "Asia/Kolkata",
    compactTables: false,
  };
}

export function parseUserPrefs(raw: string | null | undefined): UserPreferences {
  const defaults = defaultUserPrefs();
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return defaults;

    if (typeof parsed.dialMode === "string" && DIAL_MODES.includes(parsed.dialMode as DialMode)) {
      defaults.dialMode = parsed.dialMode as DialMode;
    }
    if (
      typeof parsed.defaultFollowUp === "string" &&
      FOLLOW_UPS.includes(parsed.defaultFollowUp as DefaultFollowUp)
    ) {
      defaults.defaultFollowUp = parsed.defaultFollowUp as DefaultFollowUp;
    }
    if (typeof parsed.defaultProjectId === "string" && parsed.defaultProjectId.trim()) {
      defaults.defaultProjectId = parsed.defaultProjectId.trim();
    } else if (parsed.defaultProjectId === null) {
      defaults.defaultProjectId = null;
    }
    if (typeof parsed.timezone === "string" && parsed.timezone.trim()) {
      defaults.timezone = parsed.timezone.trim();
    }
    if (typeof parsed.compactTables === "boolean") {
      defaults.compactTables = parsed.compactTables;
    }
  } catch {
    /* ignore malformed JSON */
  }
  return defaults;
}
