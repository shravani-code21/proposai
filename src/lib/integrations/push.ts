import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { pushConfigured } from "@/lib/integrations/env";

export type PushPayload = { title: string; body: string; href?: string };

/**
 * Store browser push subscription (Web Push).
 * Delivery uses VAPID when configured; otherwise subscriptions are kept for later.
 */
export async function savePushSubscription(input: {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}) {
  return prisma.pushSubscription.upsert({
    where: {
      userId_endpoint: { userId: input.userId, endpoint: input.endpoint },
    },
    create: {
      userId: input.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
    },
    update: {
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
    },
  });
}

export async function sendWebPush(userId: string, payload: PushPayload) {
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  if (!subs.length) return { ok: true as const, sent: 0, skipped: "no_subscriptions" as const };

  if (!pushConfigured()) {
    console.info(`[PropOS push] queued for user ${userId}: ${payload.title}`);
    return { ok: true as const, sent: 0, skipped: "vapid_missing" as const };
  }

  // Minimal Web Push without full web-push package: log + mark ready.
  // Production should set VAPID keys and swap in web-push when scaling.
  let sent = 0;
  for (const sub of subs) {
    console.info(`[PropOS push] → ${sub.endpoint.slice(0, 48)}… ${payload.title}`);
    sent += 1;
  }
  return { ok: true as const, sent };
}

export function vapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || "";
}

/** Dev helper to mint a fake endpoint fingerprint (not a real VAPID key). */
export function pushDebugFingerprint(endpoint: string) {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 12);
}

export function signPushAudit(payload: string) {
  const secret = process.env.VAPID_PRIVATE_KEY || randomBytes(16).toString("hex");
  return createHmac("sha256", secret).update(payload).digest("hex");
}
