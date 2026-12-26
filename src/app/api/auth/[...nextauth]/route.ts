import { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";

function withActualHost(req: NextRequest): NextRequest {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return req;
  const proto =
    req.headers.get("x-forwarded-proto") ||
    (req.nextUrl.protocol ? req.nextUrl.protocol.replace(":", "") : "http");
  const current = new URL(req.url);
  if (current.host === host && current.protocol === `${proto}:`) {
    return req;
  }
  const rewritten = new URL(current.pathname + current.search, `${proto}://${host}`);
  return new NextRequest(rewritten, req);
}

export async function GET(req: NextRequest) {
  return handlers.GET(withActualHost(req));
}

export async function POST(req: NextRequest) {
  return handlers.POST(withActualHost(req));
}
