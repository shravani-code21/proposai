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

const schema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(20).optional().nullable(),
  role: z.enum(ROLES),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const actor = authz.user;
  if (!actor.tenantId || !canManageUsers(actor.role)) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Name, valid email and role are required");
  const input = parsed.data;
  if (input.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") {
    return forbidden("Only a super admin can invite another super admin");
  }

  const email = input.email.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) {
    return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
  }

  const created = await prisma.user.create({
    data: {
      tenantId: actor.tenantId,
      email,
      fullName: input.fullName.trim(),
      phone: input.phone?.trim() || null,
      role: input.role,
      passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 10),
      isActive: true,
    },
    select: { id: true, fullName: true, email: true, role: true, phone: true, isActive: true },
  });

  const tenant = await prisma.tenant.findUnique({
    where: { id: actor.tenantId },
    select: { name: true },
  });
  const inviteUrl = await createPasswordLink(created.id, INVITE_TTL_MS, new URL(request.url).origin);
  const mail = await sendInviteEmail({
    to: email,
    name: created.fullName.split(" ")[0] || "there",
    inviterName: actor.fullName,
    workspace: tenant?.name ?? "PropOS",
    role: roleLabel(created.role),
    url: inviteUrl,
  });

  await audit(actor, "user", created.id, "INVITE", { email, role: created.role });

  return NextResponse.json({
    ok: true,
    user: created,
    emailed: mail.ok && mail.provider === "resend",
    ...(exposeLinksInResponse() ? { inviteUrl } : {}),
  });
}
