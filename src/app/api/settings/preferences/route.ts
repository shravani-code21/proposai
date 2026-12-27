import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireApiUser } from "@/lib/api-auth";
import { extractAvatarFromPrefs, mergeAvatarIntoPrefs } from "@/lib/avatar";
import { prisma } from "@/lib/db";
import { parseUserPrefs, type UserPreferences } from "@/lib/user-prefs";
import { audit } from "@/lib/workflow";

const preferencesSchema = z.object({
  dialMode: z.enum(["auto", "exotel", "tel"]),
  defaultFollowUp: z.enum(["2h", "tomorrow", "2d", "none"]),
  defaultProjectId: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  timezone: z.string().trim().min(1, "Timezone is required").max(64),
  compactTables: z.boolean(),
});

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;

  const user = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { preferences: true },
  });

  return NextResponse.json({
    preferences: parseUserPrefs(user?.preferences),
  });
}

export async function PUT(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const parsed = preferencesSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid preferences payload");
  }

  const nextPrefs: UserPreferences = {
    dialMode: parsed.data.dialMode,
    defaultFollowUp: parsed.data.defaultFollowUp,
    defaultProjectId: parsed.data.defaultProjectId ?? null,
    timezone: parsed.data.timezone,
    compactTables: parsed.data.compactTables,
  };

  if (nextPrefs.defaultProjectId) {
    if (!authz.user.tenantId) {
      return badRequest("No workspace associated with this account");
    }
    const project = await prisma.project.findFirst({
      where: {
        id: nextPrefs.defaultProjectId,
        tenantId: authz.user.tenantId,
      },
      select: { id: true },
    });
    if (!project) {
      return badRequest("Selected project does not belong to your workspace");
    }
  }

  const existing = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { preferences: true },
  });
  const preservedAvatar = extractAvatarFromPrefs(existing?.preferences);
  const serialized = mergeAvatarIntoPrefs(JSON.stringify(nextPrefs), preservedAvatar);

  await prisma.user.update({
    where: { id: authz.user.id },
    data: { preferences: serialized },
  });

  await audit(authz.user, "user", authz.user.id, "UPDATE_PREFERENCES", nextPrefs);

  return NextResponse.json({ ok: true, preferences: nextPrefs });
}
