import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";

const EXTRA_DUMMY_EMAILS = [
  "director@propos.ai",
  "head@propos.ai",
  "manager@propos.ai",
  "caller@propos.ai",
  "field@propos.ai",
  "cp@propos.ai",
  "postsales@propos.ai",
  "accounts@propos.ai",
  "buyer@propos.ai",
];

const REQUIRED_CALLERS = [
  { email: "tanisha@propos.ai", fullName: "Tanisha Kulkarni", phone: "+919822100001" },
  { email: "shreya@propos.ai", fullName: "Shreya Deshmukh", phone: "+919822100002" },
  { email: "rohit@propos.ai", fullName: "Rohit Verma", phone: "+919822100003" },
  { email: "siddhesh@propos.ai", fullName: "Siddhesh Sawant", phone: "+919822100004" },
  { email: "shalini@propos.ai", fullName: "Shalini Rao", phone: "+919822100005" },
] as const;

const CLEANUP_MARKER_ACTION = "SYSTEM_DUMMY_CLEANUP_V1";

async function main() {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED) {
    console.log("[cleanup-dummy-data] No DATABASE_URL set — skipping.");
    return;
  }

  const alreadyRan = await prisma.auditLog.findFirst({
    where: { entityType: "system", action: CLEANUP_MARKER_ACTION },
    select: { id: true },
  });
  if (alreadyRan) {
    console.log("[cleanup-dummy-data] Cleanup already completed previously — skipping.");
    return;
  }

  let tenant = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: { name: "Auric Homes", slug: "auric-homes" },
    });
  }

  const defaultHash = await bcrypt.hash("password123", 12);

  // Ensure Super Admin exists so workspace stays accessible.
  await prisma.user.upsert({
    where: { email: "superadmin@propos.ai" },
    update: { tenantId: tenant.id, fullName: "Admin", role: "SUPER_ADMIN", isActive: true },
    create: {
      tenantId: tenant.id,
      email: "superadmin@propos.ai",
      fullName: "Admin",
      phone: "+919876543200",
      role: "SUPER_ADMIN",
      passwordHash: defaultHash,
      isActive: true,
    },
  });

  // Ensure the 5 requested callers exist and are active.
  for (const caller of REQUIRED_CALLERS) {
    await prisma.user.upsert({
      where: { email: caller.email },
      update: {
        tenantId: tenant.id,
        fullName: caller.fullName,
        phone: caller.phone,
        role: "TELECALLER",
        isActive: true,
      },
      create: {
        tenantId: tenant.id,
        email: caller.email,
        fullName: caller.fullName,
        phone: caller.phone,
        role: "TELECALLER",
        passwordHash: defaultHash,
        isActive: true,
      },
    });
  }

  // Wipe dummy transactional data in strict FK-safe order.
  // Keeps Tenant + clean Project/Tower/Unit inventory ready for real CSV uploads.
  await prisma.whatsAppMessage.deleteMany({});
  await prisma.callAiAnalysis.deleteMany({});
  await prisma.callLog.deleteMany({});
  await prisma.callSheetItem.deleteMany({});
  await prisma.callSheet.deleteMany({});
  await prisma.siteVisit.deleteMany({});
  await prisma.unitHold.deleteMany({});
  await prisma.costSheet.deleteMany({});
  await prisma.paymentSchedule.deleteMany({});
  await prisma.booking.deleteMany({});
  await prisma.cpLeadLock.deleteMany({});
  await prisma.channelPartner.deleteMany({});
  await prisma.projectLead.deleteMany({});
  await prisma.contact.deleteMany({});
  await prisma.notificationEvent.deleteMany({});
  await prisma.passwordResetToken.deleteMany({});
  await prisma.pushSubscription.deleteMany({});
  await prisma.routingRule.deleteMany({});
  await prisma.constructionUpdate.deleteMany({});
  await prisma.projectFaq.deleteMany({});
  await prisma.projectAsset.deleteMany({});
  await prisma.auditLog.deleteMany({});

  // Reset all units back to AVAILABLE.
  await prisma.unit.updateMany({ data: { status: "AVAILABLE" } });

  // Delete the 9 extra dummy seed accounts only (never touches real accounts created later).
  const deletedUsers = await prisma.user.deleteMany({
    where: { email: { in: EXTRA_DUMMY_EMAILS } },
  });

  // Record one-time marker so future Vercel builds never wipe real data.
  await prisma.auditLog.create({
    data: {
      tenantId: tenant.id,
      entityType: "system",
      entityId: "cleanup-v1",
      action: CLEANUP_MARKER_ACTION,
      metadata: JSON.stringify({
        deletedExtraUsers: deletedUsers.count,
        keptUsers: ["superadmin@propos.ai", ...REQUIRED_CALLERS.map((c) => c.email)],
        completedAt: new Date().toISOString(),
      }),
    },
  });

  const remainingUsers = await prisma.user.findMany({
    orderBy: { email: "asc" },
    select: { email: true, fullName: true, role: true },
  });

  console.log("[cleanup-dummy-data] Done! Deleted extra users:", deletedUsers.count);
  console.log("[cleanup-dummy-data] Remaining users:", remainingUsers);
}

main()
  .catch((e) => {
    console.error("[cleanup-dummy-data] Failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
