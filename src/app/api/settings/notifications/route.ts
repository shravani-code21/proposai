import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PREFS,
  parseNotificationChannels,
  parseNotificationPrefs,
} from "@/lib/notification-prefs";

const schema = z.object({
  prefs: z.record(z.string(), z.boolean()),
  channels: z.record(z.string(), z.boolean()).optional(),
});

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;

  const user = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { notificationPrefs: true, notificationChannels: true },
  });

  return NextResponse.json({
    prefs: parseNotificationPrefs(user?.notificationPrefs),
    channels: parseNotificationChannels(user?.notificationChannels),
    keys: NOTIFICATION_PREFS.map((p) => p.id),
  });
}

export async function PUT(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const prefs = parseNotificationPrefs(JSON.stringify(parsed.data.prefs));
  const existing = await prisma.user.findUnique({
    where: { id: authz.user.id },
    select: { notificationChannels: true },
  });
  const channels = parseNotificationChannels(existing?.notificationChannels);
  for (const c of NOTIFICATION_CHANNELS) {
    const next = parsed.data.channels?.[c.id];
    if (typeof next === "boolean") channels[c.id] = next;
  }

  await prisma.user.update({
    where: { id: authz.user.id },
    data: {
      notificationPrefs: JSON.stringify(prefs),
      notificationChannels: JSON.stringify(channels),
    },
  });

  return NextResponse.json({ ok: true, prefs, channels });
}
