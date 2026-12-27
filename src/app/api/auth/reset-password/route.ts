import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin } from "@/lib/security";
import { notifyUsers } from "@/lib/integrations/notify";
import { strongPasswordSchema } from "@/lib/validation";

const schema = z.object({
  token: z.string().min(20),
  password: strongPasswordSchema,
});

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function POST(request: Request) {
  const originBlock = assertSameOrigin(request);
  if (originBlock) return originBlock;

  const limited = rateLimit(clientKey(request, "reset-password"), {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const tokenHash = hashToken(parsed.data.token);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    return NextResponse.json(
      { error: "This reset link is invalid or expired." },
      { status: 400 },
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, passwordChangedAt: new Date() },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  const user = await prisma.user.findUnique({
    where: { id: record.userId },
    select: { tenantId: true },
  });
  if (user?.tenantId) {
    await notifyUsers({
      tenantId: user.tenantId,
      userIds: [record.userId],
      type: "account-security",
      title: "Your password was changed",
      body: "If this wasn't you, reset it again right away and tell your admin.",
      href: "/settings/profile",
    });
  }

  return NextResponse.json({ ok: true });
}
