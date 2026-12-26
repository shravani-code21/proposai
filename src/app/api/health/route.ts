import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { envHealth } from "@/lib/env";

/** Liveness + basic dependency check for load balancers. */
export async function GET() {
  await connection();
  const env = envHealth();
  let database: "ok" | "error" = "ok";
  let dbError: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (e) {
    database = "error";
    dbError = e instanceof Error ? e.message : "Database unreachable";
  }

  const ok = env.ok && database === "ok";
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      service: "propos-ai",
      time: new Date().toISOString(),
      checks: {
        env: env.ok ? "ok" : "error",
        database,
      },
      ...(env.ok ? {} : { envError: env.error }),
      ...(dbError ? { dbError } : {}),
    },
    {
      status: ok ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
