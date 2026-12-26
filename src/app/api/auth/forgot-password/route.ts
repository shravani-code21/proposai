import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin } from "@/lib/security";
import { passwordResetEmailHtml, sendEmail } from "@/lib/integrations/email";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";

const schema = z.object({
  email: z.string().email(),
});

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function POST(request: Request) {
  const originBlock = assertSameOrigin(request);
  if (originBlock) return originBlock;

  const limited = rateLimit(clientKey(request, "forgot-password"), {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      ok: true,
      message: "If an account exists, a reset link is ready.",
    });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  let resetUrl: string | undefined;
  let emailed = false;
  if (user?.isActive) {
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt,
      },
    });

    const base =
      process.env.AUTH_URL ||
      process.env.NEXTAUTH_URL ||
      new URL(request.url).origin;
    resetUrl = `${base.replace(/\/$/, "")}/reset-password?token=${token}`;

    const mail = await sendEmail({
      to: user.email,
      subject: "Reset your PropOS password",
      html: passwordResetEmailHtml(resetUrl, user.fullName.split(" ")[0] || "there"),
      text: `Reset your PropOS password: ${resetUrl}`,
    });
    emailed = mail.ok && mail.provider === "resend";

    if (user.tenantId) {
      await upsertIntegrationStatus({
        tenantId: user.tenantId,
        provider: "EMAIL",
        status: mail.ok ? "CONNECTED" : "ERROR",
        lastError: mail.ok ? null : mail.error,
        touched: mail.ok,
      });
    }

    console.info(
      `[PropOS] Password reset for ${email}: ${resetUrl} (emailed=${emailed})`,
    );
  }

  const exposeLink =
    process.env.NODE_ENV !== "production" ||
    process.env.PASSWORD_RESET_SHOW_LINK === "true";

  return NextResponse.json({
    ok: true,
    message: emailed
      ? "If an account exists, a reset email was sent."
      : "If an account exists, a reset link is ready.",
    emailed,
    ...(exposeLink && resetUrl ? { resetUrl } : {}),
  });
}
