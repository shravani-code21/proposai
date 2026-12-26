import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { lastJobRun, runScheduledJobs } from "@/lib/jobs";
import { isSuperAdmin } from "@/lib/rbac";
import { assertSameOrigin } from "@/lib/security";

function hasCronSecret(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function authorized(request: Request, mutate: boolean) {
  if (hasCronSecret(request)) return true;
  if (mutate && assertSameOrigin(request)) return false;
  const session = await auth();
  return isSuperAdmin(session?.user?.role);
}

/** External schedulers (Vercel cron, GitHub Actions, crontab) POST here every minute. */
export async function POST(request: Request) {
  if (!(await authorized(request, true))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await runScheduledJobs());
}

export async function GET(request: Request) {
  if (!(await authorized(request, false))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ last: lastJobRun() });
}
