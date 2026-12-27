import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import {
  createPasswordLink,
  exposeLinksInResponse,
  INVITE_TTL_MS,
  sendInviteEmail,
} from "@/lib/password-tokens";
import { canManageUsers, ROLES, roleLabel } from "@/lib/rbac";
import { audit } from "@/lib/workflow";
import { emailSchema, phoneSchema, strongPasswordSchema } from "@/lib/validation";

const schema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  email: emailSchema,
  phone: phoneSchema.optional().nullable(),
  role: z.enum(ROLES),
  temporaryPassword: z.union([z.literal(""), strongPasswordSchema]).optional(),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const actor = authz.user;
  if (!actor.tenantId || !canManageUsers(actor.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Name, valid email and role are required");
  }
  const input = parsed.data;
  if (input.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") {
    return forbidden("Only a super admin can invite another super admin");
  }

  const email = input.email.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) {
    return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
  }

  const tempPassword = input.temporaryPassword?.trim() || "";
  const passwordPlain = tempPassword || randomBytes(24).toString("hex");
  const created = await prisma.user.create({
    data: {
      tenantId: actor.tenantId,
      email,
      fullName: input.fullName.trim(),
      phone: input.phone?.trim() || null,
      role: input.role,
      // Cost 12 bcrypt hash; passwordChangedAt stays null so first login prompts a password update.
      passwordHash: await bcrypt.hash(passwordPlain, 12),
      passwordChangedAt: null,
      profileEditedAt: null,
      isActive: true,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      phone: true,
      isActive: true,
      passwordChangedAt: true,
      profileEditedAt: true,
    },
  });

  const tenant = await prisma.tenant.findUnique({
    where: { id: actor.tenantId },
    select: { name: true },
  });
  const inviteUrl = await createPasswordLink(created.id, INVITE_TTL_MS, new URL(request.url).origin);
  const mail = tempPassword
    ? { ok: true as const, provider: "temp-password" as const }
    : await sendInviteEmail({
        to: email,
        name: created.fullName.split(" ")[0] || "there",
        inviterName: actor.fullName,
        workspace: tenant?.name ?? "PropOS",
        role: roleLabel(created.role),
        url: inviteUrl,
      });

  await audit(actor, "user", created.id, "INVITE", {
    email,
    role: created.role,
    usedTemporaryPassword: Boolean(tempPassword),
  });

  return NextResponse.json({
    ok: true,
    user: created,
    emailed: mail.ok && mail.provider === "resend",
    usedTemporaryPassword: Boolean(tempPassword),
    ...(exposeLinksInResponse() && !tempPassword ? { inviteUrl } : {}),
  });
}
