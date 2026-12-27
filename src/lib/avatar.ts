export const MAX_AVATAR_DATA_URL_LENGTH = 280_000; // ~200 KB binary

const ALLOWED_AVATAR_PREFIXES = [
  "data:image/jpeg;base64,",
  "data:image/png;base64,",
  "data:image/webp;base64,",
];

export function isValidAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.length === 0 || value.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  const prefix = ALLOWED_AVATAR_PREFIXES.find((p) => value.startsWith(p));
  if (!prefix) return false;
  const b64 = value.slice(prefix.length);
  return /^[A-Za-z0-9+/]+={0,2}$/.test(b64);
}

export function extractAvatarFromPrefs(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return isValidAvatarDataUrl(parsed?.avatarDataUrl) ? parsed.avatarDataUrl : null;
  } catch {
    return null;
  }
}

export function mergeAvatarIntoPrefs(
  raw: string | null | undefined,
  avatarDataUrl: string | null,
): string {
  let obj: Record<string, unknown> = {};
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      obj = {};
    }
  }
  if (avatarDataUrl) obj.avatarDataUrl = avatarDataUrl;
  else delete obj.avatarDataUrl;
  return JSON.stringify(obj);
}
