import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";

const DEMO_CALLERS = [
  { email: "tanisha@propos.ai", fullName: "Tanisha Kulkarni", phone: "+919822100001" },
  { email: "shreya@propos.ai", fullName: "Shreya Deshmukh", phone: "+919822100002" },
  { email: "rohit@propos.ai", fullName: "Rohit Verma", phone: "+919822100003" },
  { email: "siddhesh@propos.ai", fullName: "Siddhesh Sawant", phone: "+919822100004" },
  { email: "shalini@propos.ai", fullName: "Shalini Rao", phone: "+919822100005" },
] as const;

async function main() {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
    console.log("[seed-demo-callers] No DATABASE_URL set — skipping.");
    return;
  }

  const tenant = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
  if (!tenant) {
    console.log("[seed-demo-callers] No tenant found — skipping.");
    return;
  }

  const passwordHash = await bcrypt.hash("password123", 10);
  let created = 0;
  let updated = 0;

  for (const caller of DEMO_CALLERS) {
    const existing = await prisma.user.findUnique({
      where: { email: caller.email },
      select: { id: true },
    });

    if (existing) {
      await prisma.user.update({
        where: { email: caller.email },
        data: {
          tenantId: tenant.id,
          fullName: caller.fullName,
          phone: caller.phone,
          role: "TELECALLER",
          isActive: true,
        },
      });
      updated += 1;
    } else {
      await prisma.user.create({
        data: {
          tenantId: tenant.id,
          email: caller.email,
          fullName: caller.fullName,
          phone: caller.phone,
          role: "TELECALLER",
          passwordHash,
          isActive: true,
        },
      });
      created += 1;
    }
  }

  console.log(
    `[seed-demo-callers] Ready: ${created} created, ${updated} updated (tenant: ${tenant.name}).`,
  );
}

main()
  .catch((e) => {
    console.error("[seed-demo-callers] Failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
