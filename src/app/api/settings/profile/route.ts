import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/workflow";
import { phoneSchema } from "@/lib/validation";

const PROFILE_EDIT_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

const updateProfileSchema = z
  .object({
    phone: phoneSchema
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .strict();

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;

  const user = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      passwordChangedAt: true,
      profileEditedAt: true,
      tenant: { select: { id: true, name: true } },
      _count: { select: { assignedLeads: true, callSheetsAssigned: true } },
    },
  });

  if (!user) return notFound("User not found");

  return NextResponse.json({ profile: user });
}

export async function PATCH(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const rawBody = await request.json().catch(() => null);
  if (
    rawBody &&
    typeof rawBody === "object" &&
    ("fullName" in rawBody || "email" in rawBody || "role" in rawBody)
  ) {
    return badRequest("Name, email, and role cannot be changed.");
  }

  const parsed = updateProfileSchema.safeParse(rawBody);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid profile data");
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { id: true, fullName: true, phone: true, profileEditedAt: true },
  });
  if (!currentUser) return notFound("User not found");

  const nextPhone = parsed.data.phone ?? null;
  const isFirstSetup = !currentUser.profileEditedAt;
  if (!isFirstSetup && nextPhone === (currentUser.phone ?? null)) {
    return NextResponse.json({
      ok: true,
      unchanged: true,
      profile: {
        id: currentUser.id,
        fullName: currentUser.fullName,
        phone: currentUser.phone,
        profileEditedAt: currentUser.profileEditedAt,
      },
    });
  }

  if (currentUser.profileEditedAt) {
    const nextEditAt = new Date(
      currentUser.profileEditedAt.getTime() + PROFILE_EDIT_COOLDOWN_MS,
    );
    if (Date.now() < nextEditAt.getTime()) {
      return NextResponse.json(
        {
          error: `Profile can only be edited once every 30 days. Next edit available on ${nextEditAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`,
          nextEditAt: nextEditAt.toISOString(),
        },
        { status: 429 },
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: authz.user.id },
    data: {
      phone: nextPhone,
      profileEditedAt: new Date(),
    },
    select: {
      id: true,
      fullName: true,
      phone: true,
      profileEditedAt: true,
    },
  });

  await audit(authz.user, "user", authz.user.id, "UPDATE_PROFILE", {
    phone: updated.phone,
  });

  return NextResponse.json({ ok: true, profile: updated });
}
