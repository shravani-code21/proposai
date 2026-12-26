import "dotenv/config";
import { prisma } from "../src/lib/db";

async function main() {
  const tenant = await prisma.tenant.findFirst();
  const projects = await prisma.project.findMany({ take: 5 });
  const gv =
    projects.find((p) => p.slug.includes("green") || p.name.includes("Green")) ||
    projects[0];
  if (!tenant || !gv) {
    console.log("No tenant/project — run npm run db:seed first");
    return;
  }

  const cu = await prisma.constructionUpdate.count({ where: { projectId: gv.id } });
  if (cu === 0) {
    await prisma.constructionUpdate.createMany({
      data: [
        {
          projectId: gv.id,
          label: "Foundation complete",
          percentComplete: 100,
          targetDate: "Mar 2025",
          sortOrder: 0,
        },
        {
          projectId: gv.id,
          label: "Structure – 10th slab",
          percentComplete: 72,
          targetDate: "Dec 2025",
          sortOrder: 1,
        },
        {
          projectId: gv.id,
          label: "Brickwork & plaster",
          percentComplete: 40,
          targetDate: "Jun 2026",
          sortOrder: 2,
        },
        {
          projectId: gv.id,
          label: "Possession handover",
          percentComplete: 0,
          targetDate: "Dec 2027",
          sortOrder: 3,
        },
      ],
    });
    console.log("Seeded construction updates");
  } else {
    console.log("Construction updates exist:", cu);
  }

  const rr = await prisma.routingRule.count({ where: { tenantId: tenant.id } });
  if (rr === 0) {
    await prisma.routingRule.createMany({
      data: [
        {
          tenantId: tenant.id,
          name: "New inbound lead",
          slaMinutes: 15,
          assignPool: "TELECALLERS",
          projectId: gv.id,
          description: "Round-robin telecallers",
        },
        {
          tenantId: tenant.id,
          name: "Site visit booked",
          slaMinutes: 120,
          assignPool: "FIELD",
          description: "Confirm field executive within 2 hours",
        },
        {
          tenantId: tenant.id,
          name: "CP locked lead",
          slaMinutes: 2880,
          assignPool: "MANAGERS",
          description: "Notify CP manager before exclusivity expiry",
        },
      ],
    });
    console.log("Seeded routing rules");
  } else {
    console.log("Routing rules exist:", rr);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
