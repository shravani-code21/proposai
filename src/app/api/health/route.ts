import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { envHealth } from "@/lib/env";
import { logEvent } from "@/lib/logger";

/** Liveness + dependency check with Server-Timing latency header. */
export async function GET() {
  await connection();
  const startedAt = performance.now();
  const env = envHealth();
  let database: "ok" | "error" = "ok";
  let dbError: string | undefined;

  const dbStart = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (e) {
    database = "error";
    dbError = e instanceof Error ? e.message : "Database unreachable";
  }
  const dbMs = Math.round((performance.now() - dbStart) * 10) / 10;
  const totalMs = Math.round((performance.now() - startedAt) * 10) / 10;

  const ok = env.ok && database === "ok";
  if (!ok) {
    logEvent("error", "health.degraded", { envOk: env.ok, database, dbMs, totalMs, error: dbError });
  }

  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      service: "propos-ai",
      time: new Date().toISOString(),
      latencyMs: totalMs,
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
        "Server-Timing": `db;dur=${dbMs}, total;dur=${totalMs}`,
      },
    },
  );
}
