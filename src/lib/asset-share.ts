import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "propos-dev-asset-share-secret"
  );
}

export type AssetSharePayload = {
  assetId: string;
  leadId?: string | null;
  exp: number;
};

export function signAssetShareToken(
  input: { assetId: string; leadId?: string | null },
  ttlSec = DEFAULT_TTL_SEC,
): string {
  const payload: AssetSharePayload = {
    assetId: input.assetId,
    leadId: input.leadId ?? null,
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyAssetShareToken(token: string): AssetSharePayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = createHmac("sha256", getSecret()).update(body).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AssetSharePayload;
    if (!parsed.assetId || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
