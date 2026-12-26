import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canCreateProject } from "@/lib/rbac";

const createSchema = z.object({
  name: z.string().min(2),
  projectType: z.string().default("RESIDENTIAL"),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  towers: z
    .array(
      z.object({
        name: z.string().min(1),
        floors: z.number().int().min(1).max(200).optional().nullable(),
        unitsPerFloor: z.number().int().min(1).max(40).optional().nullable(),
      }),
    )
    .optional(),
});

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const session = { user: authz.user };
  if (!session.user.tenantId) return forbidden();
  if (!canCreateProject(session.user.role)) {
    return forbidden();
  }

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const base = slugify(parsed.data.name) || `project-${Date.now()}`;
  let slug = base;
  let i = 1;
  while (
    await prisma.project.findFirst({
      where: { tenantId: session.user.tenantId, slug },
    })
  ) {
    slug = `${base}-${i++}`;
  }

  const towersInput = parsed.data.towers?.filter((t) => t.name.trim()) ?? [];

  const project = await prisma.project.create({
    data: {
      tenantId: session.user.tenantId,
      name: parsed.data.name,
      slug,
      projectType: parsed.data.projectType,
      city: parsed.data.city || null,
      state: parsed.data.state || null,
      address: parsed.data.address || null,
      status: "ACTIVE",
      towers: {
        create: towersInput.map((tower, index) => ({
          name: tower.name.trim(),
          floors: tower.floors ?? null,
          sortOrder: index,
          units: {
            create: buildUnits(tower.floors ?? 1, tower.unitsPerFloor ?? 4, tower.name),
          },
        })),
      },
    },
    include: {
      towers: { include: { _count: { select: { units: true } } } },
    },
  });

  await prisma.auditLog.create({
    data: {
      tenantId: session.user.tenantId,
      userId: session.user.id,
      entityType: "project",
      entityId: project.id,
      action: "CREATE",
      metadata: JSON.stringify({
        name: project.name,
        towers: towersInput.length,
      }),
    },
  });

  return NextResponse.json({ project });
}

function buildUnits(floors: number, unitsPerFloor: number, towerName: string) {
  const safeFloors = Math.min(Math.max(floors, 1), 40);
  const safeUnits = Math.min(Math.max(unitsPerFloor, 1), 12);
  const units: {
    unitNumber: string;
    floor: number;
    unitType: string;
    status: string;
    basePrice: number;
  }[] = [];

  for (let floor = 1; floor <= safeFloors; floor++) {
    for (let u = 1; u <= safeUnits; u++) {
      units.push({
        unitNumber: `${floor}${String(u).padStart(2, "0")}`,
        floor,
        unitType: towerName.toLowerCase().includes("shop") ? "SHOP" : "2 BHK",
        status: "AVAILABLE",
        basePrice: 45_00_000 + floor * 25_000 + u * 10_000,
      });
    }
  }
  return units;
}
