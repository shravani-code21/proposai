import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { webhookPublicBase } from "@/lib/integrations/env";
import { sendEmail } from "@/lib/integrations/email";

export const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** One-time set-password link (used for both resets and invites). */
export async function createPasswordLink(userId: string, ttlMs: number, origin?: string) {
  const token = randomBytes(32).toString("hex");
  await prisma.passwordResetToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMs) },
  });
  const base = (webhookPublicBase() || origin || "http://localhost:3000").replace(/\/$/, "");
  return `${base}/reset-password?token=${token}`;
}

export async function sendInviteEmail(input: {
  to: string;
  name: string;
  inviterName: string;
  workspace: string;
  role: string;
  url: string;
}) {
  return sendEmail({
    to: input.to,
    subject: `${input.inviterName} invited you to ${input.workspace} on PropOS`,
    text: `Hi ${input.name}, you've been added to ${input.workspace} as ${input.role}. Set your password (link valid 72 hours): ${input.url}`,
    html: `
  <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#0a0a0a">
    <h1 style="font-size:20px;margin:0 0 12px">You're invited to ${input.workspace}</h1>
    <p style="color:#6b7280;font-size:14px;line-height:1.5">${input.inviterName} added you to PropOS as <b>${input.role}</b>. Set a password to sign in. This link is valid for 72 hours.</p>
    <p style="margin:24px 0"><a href="${input.url}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px">Set password</a></p>
    <p style="color:#9ca3af;font-size:12px;word-break:break-all">${input.url}</p>
  </div>`,
  });
}

export function exposeLinksInResponse() {
  return process.env.NODE_ENV !== "production" || process.env.PASSWORD_RESET_SHOW_LINK === "true";
}
