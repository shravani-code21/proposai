import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";

const CORE_ACCOUNTS = [
  { email: "superadmin@propos.ai", fullName: "Admin", phone: "+919876543200", role: "SUPER_ADMIN" },
  { email: "director@propos.ai", fullName: "Director", phone: "+919876543210", role: "DIRECTOR" },
  { email: "head@propos.ai", fullName: "Project Head", phone: "+919876543211", role: "PROJECT_HEAD" },
  { email: "manager@propos.ai", fullName: "Sales Manager", phone: "+919876543212", role: "SALES_MANAGER" },
  { email: "tanisha@propos.ai", fullName: "Tanisha Kulkarni", phone: "+919822100001", role: "TELECALLER" },
  { email: "shreya@propos.ai", fullName: "Shreya Deshmukh", phone: "+919822100002", role: "TELECALLER" },
  { email: "rohit@propos.ai", fullName: "Rohit Verma", phone: "+919822100003", role: "TELECALLER" },
  { email: "siddhesh@propos.ai", fullName: "Siddhesh Sawant", phone: "+919822100004", role: "TELECALLER" },
  { email: "shalini@propos.ai", fullName: "Shalini Rao", phone: "+919822100005", role: "TELECALLER" },
] as const;

async function main() {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
    console.log("[seed-demo-callers] No DATABASE_URL set — skipping.");
    return;
  }

  let tenant = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: { name: "Auric Homes", slug: "auric-homes" },
    });
  }

  const passwordHash = await bcrypt.hash("password123", 12);
  let created = 0;
  let updated = 0;

  for (const acct of CORE_ACCOUNTS) {
    const existing = await prisma.user.findUnique({
      where: { email: acct.email },
      select: { id: true },
    });

    if (existing) {
      await prisma.user.update({
        where: { email: acct.email },
        data: {
          tenantId: tenant.id,
          role: acct.role,
          isActive: true,
        },
      });
      updated += 1;
    } else {
      await prisma.user.create({
        data: {
          tenantId: tenant.id,
          email: acct.email,
          fullName: acct.fullName,
          phone: acct.phone,
          role: acct.role,
          passwordHash,
          passwordChangedAt: null,
          profileEditedAt: null,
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
