import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/lib/integrations/notify";
import { audit } from "@/lib/workflow";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128, "New password must be at most 128 characters"),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const parsed = changePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid password payload");
  }

  const { currentPassword, newPassword } = parsed.data;

  const dbUser = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { id: true, passwordHash: true, tenantId: true },
  });
  if (!dbUser) return notFound("User not found");

  const valid = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!valid) {
    return badRequest("Current password is incorrect");
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const passwordChangedAt = new Date();

  await prisma.user.update({
    where: { id: authz.user.id },
    data: { passwordHash, passwordChangedAt },
  });

  await audit(authz.user, "user", authz.user.id, "CHANGE_PASSWORD");

  const tenantId = authz.user.tenantId ?? dbUser.tenantId;
  if (tenantId) {
    await notifyUsers({
      tenantId,
      userIds: [authz.user.id],
      type: "account-security",
      title: "Password changed",
      body: "Your PropOS account password was updated. If you did not make this change, contact your administrator immediately.",
      href: "/settings/security",
    }).catch(() => {
      /* don't fail password update if notification dispatch fails */
    });
  }

  return NextResponse.json({ ok: true, passwordChangedAt });
}
