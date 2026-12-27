import { createRequire } from "node:module";
import path from "node:path";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { attachDatabasePool } from "@vercel/functions";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaMode: "sqlite" | "pg" | undefined;
  pgPool: Pool | undefined;
};

function resolveSqliteUrl(raw: string): string {
  const withoutScheme = raw.slice("file:".length);
  const absPath = path.isAbsolute(withoutScheme)
    ? withoutScheme
    : path.resolve(process.cwd(), withoutScheme);
  return `file:${absPath}`;
}

function createSqliteClient(rawUrl: string): PrismaClient {
  // Local dev only: loaded at runtime so Vercel/Postgres builds never bundle .data/sqlite-client.
  const runtimeRequire = createRequire(path.join(process.cwd(), "package.json"));
  const sqliteClientDir = path.join(process.cwd(), ".data", "sqlite-client");
  const { PrismaBetterSqlite3 } = runtimeRequire("@prisma/adapter-better-sqlite3") as {
    PrismaBetterSqlite3: new (config: { url: string }) => unknown;
  };
  const { PrismaClient: SqlitePrismaClient } = runtimeRequire(sqliteClientDir) as {
    PrismaClient: new (opts: { adapter: unknown; log?: ("error" | "warn")[] }) => PrismaClient;
  };
  const adapter = new PrismaBetterSqlite3({ url: resolveSqliteUrl(rawUrl) });
  return new SqlitePrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

function createPrismaClient(): PrismaClient {
  const rawUrl = process.env.DATABASE_URL;
  if (!process.env.VERCEL && rawUrl?.startsWith("file:")) {
    return createSqliteClient(rawUrl);
  }

  const pool =
    globalForPrisma.pgPool ??
    new Pool({
      connectionString: process.env.DATABASE_URL_POOLED ?? rawUrl,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
    });

  if (process.env.VERCEL) {
    attachDatabasePool(pool);
  } else if (process.env.NODE_ENV !== "production") {
    globalForPrisma.pgPool = pool;
  }

  const adapter = new PrismaPg(pool);
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

function getPrismaClient(): PrismaClient {
  const mode: "sqlite" | "pg" =
    !process.env.VERCEL && process.env.DATABASE_URL?.startsWith("file:") ? "sqlite" : "pg";
  const cached = globalForPrisma.prisma;
  if (
    cached &&
    globalForPrisma.prismaMode === mode &&
    typeof (cached as { routingRule?: unknown }).routingRule !== "undefined" &&
    typeof (cached as { passwordResetToken?: unknown }).passwordResetToken !== "undefined" &&
    typeof (cached as { whatsAppMessage?: unknown }).whatsAppMessage !== "undefined"
  ) {
    return cached;
  }
  const client = createPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
    globalForPrisma.prismaMode = mode;
  }
  return client;
}

export const prisma = getPrismaClient();
