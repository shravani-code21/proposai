import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;

  const url = new URL(request.url);
  const limit = Math.min(Number(url.searchParams.get("limit")) || 20, 100);
  const unreadOnly = url.searchParams.get("unread") === "1";

  const where = {
    userId: authz.user.id,
    channel: "in_app",
    ...(unreadOnly ? { readAt: null } : {}),
  };

  const [items, unread] = await Promise.all([
    prisma.notificationEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),
    prisma.notificationEvent.count({
      where: { userId: authz.user.id, channel: "in_app", readAt: null },
    }),
  ]);

  return NextResponse.json({ items, unread });
}

const readSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(z.string().min(1)).min(1).max(200) }),
]);

export async function PATCH(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const parsed = readSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const result = await prisma.notificationEvent.updateMany({
    where: {
      userId: authz.user.id,
      channel: "in_app",
      readAt: null,
      ...("ids" in parsed.data ? { id: { in: parsed.data.ids } } : {}),
    },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ ok: true, updated: result.count });
}
