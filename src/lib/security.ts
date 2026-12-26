import { NextResponse } from "next/server";

/**
 * Block cross-site mutation attempts (simple CSRF defense for cookie sessions).
 * Allows same-origin browser calls and non-browser clients without Origin/Referer
 * only when AUTH_ALLOW_NO_ORIGIN=true (local tooling / mobile later).
 */
export function assertSameOrigin(request: Request): NextResponse | null {
  if (process.env.AUTH_ALLOW_NO_ORIGIN === "true") return null;

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = request.headers.get("host");
  if (!host) {
    return NextResponse.json({ error: "Invalid host" }, { status: 400 });
  }

  const allowed = new Set<string>();
  const authUrl = process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  if (authUrl) {
    try {
      allowed.add(new URL(authUrl).origin);
    } catch {
      /* ignore bad env */
    }
  }
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  allowed.add(`${proto}://${host}`);
  allowed.add(`https://${host}`);
  allowed.add(`http://${host}`);

  if (origin) {
    if (!allowed.has(origin)) {
      return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
    }
    return null;
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowed.has(refOrigin)) {
        return NextResponse.json({ error: "Referer not allowed" }, { status: 403 });
      }
      return null;
    } catch {
      return NextResponse.json({ error: "Invalid referer" }, { status: 403 });
    }
  }

  // No Origin/Referer — reject mutating browser-less probes in production.
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Missing origin" }, { status: 403 });
  }

  return null;
}
