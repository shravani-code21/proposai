import { prisma } from "@/lib/db";
import {
  getPrefDef,
  parseNotificationChannels,
  parseNotificationPrefs,
  type NotificationPrefId,
} from "@/lib/notification-prefs";
import { webhookPublicBase } from "@/lib/integrations/env";
import { sendEmail } from "@/lib/integrations/email";
import { sendWebPush } from "@/lib/integrations/push";
import { sendWhatsAppTemplate } from "@/lib/integrations/whatsapp";
import type { Role } from "@/lib/rbac";

export type NotifyInput = {
  tenantId: string;
  userIds: (string | null | undefined)[];
  type: NotificationPrefId;
  title: string;
  body: string;
  href?: string;
  /** Skip users who already received an alert with this key. */
  dedupeKey?: string;
  excludeUserIds?: (string | null | undefined)[];
};

export function appUrl(href: string) {
  if (/^https?:\/\//.test(href)) return href;
  const base = webhookPublicBase() || "http://localhost:3000";
  return `${base}${href.startsWith("/") ? "" : "/"}${href}`;
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function emailHtml(title: string, body: string, link?: string) {
  return `
  <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#0a0a0a">
    <h1 style="font-size:18px;margin:0 0 10px">${escapeHtml(title)}</h1>
    <p style="color:#374151;font-size:14px;line-height:1.55;white-space:pre-line">${escapeHtml(body)}</p>
    ${
      link
        ? `<p style="margin:22px 0"><a href="${link}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px">Open in PropOS</a></p>`
        : ""
    }
    <p style="color:#9ca3af;font-size:12px">Manage alerts in PropOS → Settings → Notifications.</p>
  </div>`;
}

/**
 * Fan out an alert: always in-app, then email / push / WhatsApp per the
 * recipient's type and channel preferences. Returns recipients reached.
 */
export async function notifyUsers(input: NotifyInput): Promise<number> {
  const exclude = new Set(input.excludeUserIds?.filter(Boolean) as string[] | undefined);
  const ids = [...new Set(input.userIds.filter((id): id is string => Boolean(id)))].filter(
    (id) => !exclude.has(id),
  );
  if (ids.length === 0) return 0;

  const users = await prisma.user.findMany({
    where: { id: { in: ids }, isActive: true },
    select: {
      id: true,
      email: true,
      phone: true,
      notificationPrefs: true,
      notificationChannels: true,
    },
  });

  let already = new Set<string>();
  if (input.dedupeKey) {
    const sent = await prisma.notificationEvent.findMany({
      where: { userId: { in: ids }, dedupeKey: input.dedupeKey },
      select: { userId: true },
    });
    already = new Set(sent.map((s) => s.userId));
  }

  const def = getPrefDef(input.type);
  const link = input.href ? appUrl(input.href) : undefined;
  let reached = 0;

  for (const user of users) {
    if (already.has(user.id)) continue;
    const prefs = parseNotificationPrefs(user.notificationPrefs);
    if (!def?.locked && prefs[input.type] === false) continue;
    const channels = parseNotificationChannels(user.notificationChannels);

    const record = (channel: string) =>
      prisma.notificationEvent.create({
        data: {
          tenantId: input.tenantId,
          userId: user.id,
          type: input.type,
          title: input.title,
          body: input.body,
          href: input.href || null,
          channel,
          status: "SENT",
          dedupeKey: input.dedupeKey ?? null,
          readAt: channel === "in_app" ? null : new Date(),
        },
      });

    await record("in_app");
    reached += 1;

    if (channels.email || def?.locked) {
      const mail = await sendEmail({
        to: user.email,
        subject: input.title,
        text: `${input.body}${link ? `\n\n${link}` : ""}`,
        html: emailHtml(input.title, input.body, link),
      });
      if (mail.ok && mail.provider !== "log") await record("email");
    }

    if (channels.push) {
      const push = await sendWebPush(user.id, {
        title: input.title,
        body: input.body,
        href: input.href,
      });
      if (push.ok && push.sent > 0) await record("push");
    }

    if (channels.whatsapp && def?.whatsapp && user.phone) {
      const wa = await sendWhatsAppTemplate({
        toPhone: user.phone,
        template: "propos_alert",
        bodyParams: [input.title, input.body],
      });
      if (wa.ok) await record("whatsapp");
    }
  }

  return reached;
}

/** Active tenant users holding any of `roles`. */
export async function userIdsByRole(tenantId: string, roles: readonly Role[]) {
  const users = await prisma.user.findMany({
    where: { tenantId, isActive: true, role: { in: [...roles] } },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

export async function notifyRoles(
  input: Omit<NotifyInput, "userIds"> & {
    roles: readonly Role[];
    alsoUserIds?: (string | null | undefined)[];
  },
) {
  const ids = await userIdsByRole(input.tenantId, input.roles);
  return notifyUsers({ ...input, userIds: [...ids, ...(input.alsoUserIds ?? [])] });
}
