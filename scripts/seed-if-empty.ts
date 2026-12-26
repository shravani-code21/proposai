import "dotenv/config";
import { execSync } from "node:child_process";
import { prisma } from "../src/lib/db";

async function main() {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
    console.log("[seed-if-empty] No DATABASE_URL set — skipping seed.");
    return;
  }

  let tenantCount = 0;
  try {
    tenantCount = await prisma.tenant.count();
  } finally {
    await prisma.$disconnect();
  }

  if (tenantCount > 0) {
    console.log(`[seed-if-empty] Database already has ${tenantCount} tenant(s) — skipping seed.`);
    return;
  }

  console.log("[seed-if-empty] Empty database detected — running prisma/seed.ts…");
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
}

main().catch((e) => {
  console.error("[seed-if-empty] Failed:", e);
  process.exit(1);
});
