import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, notFound, requireApiUser } from "@/lib/api-auth";
import {
  isValidAvatarDataUrl,
  mergeAvatarIntoPrefs,
} from "@/lib/avatar";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/workflow";

const avatarSchema = z.object({
  dataUrl: z.string().min(32),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const parsed = avatarSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isValidAvatarDataUrl(parsed.data.dataUrl)) {
    return badRequest("Upload a valid JPEG, PNG, or WebP image (under 200 KB after resize).");
  }

  const current = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { id: true, preferences: true },
  });
  if (!current) return notFound("User not found");

  const nextPrefs = mergeAvatarIntoPrefs(current.preferences, parsed.data.dataUrl);
  await prisma.user.update({
    where: { id: authz.user.id },
    data: { preferences: nextPrefs },
  });

  await audit(authz.user, "user", authz.user.id, "UPDATE_AVATAR");

  return NextResponse.json({ ok: true, avatarUrl: parsed.data.dataUrl });
}

export async function DELETE(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const current = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { id: true, preferences: true },
  });
  if (!current) return notFound("User not found");

  const nextPrefs = mergeAvatarIntoPrefs(current.preferences, null);
  await prisma.user.update({
    where: { id: authz.user.id },
    data: { preferences: nextPrefs },
  });

  await audit(authz.user, "user", authz.user.id, "REMOVE_AVATAR");

  return NextResponse.json({ ok: true, avatarUrl: null });
}
