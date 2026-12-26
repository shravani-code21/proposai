import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function databaseUrl(): string {
  const url = process.env.DATABASE_URL ?? "file:./dev.db";
  if (url.startsWith("file:")) {
    const filePath = url.slice("file:".length);
    const resolved = path.isAbsolute(filePath)
      ? filePath
      : path.join(/*turbopackIgnore: true*/ process.cwd(), filePath);
    return `file:${resolved}`;
  }
  return url;
}

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaBetterSqlite3({ url: databaseUrl() });
  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["error", "warn"]
        : ["error"],
  });
}

function getPrismaClient(): PrismaClient {
  const cached = globalForPrisma.prisma;
  // Hot reload can keep a client generated before new models existed.
  // Hot reload can keep a client generated before new models existed.
  if (
    cached &&
    typeof (cached as { routingRule?: unknown }).routingRule !== "undefined" &&
    typeof (cached as { passwordResetToken?: unknown }).passwordResetToken !== "undefined" &&
    typeof (cached as { whatsAppMessage?: unknown }).whatsAppMessage !== "undefined"
  ) {
    return cached;
  }
  const client = createPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
  }
  return client;
}

export const prisma = getPrismaClient();