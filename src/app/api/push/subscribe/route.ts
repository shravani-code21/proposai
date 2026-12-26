import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireApiUser } from "@/lib/api-auth";
import { savePushSubscription } from "@/lib/integrations/push";
import { vapidPublicKey } from "@/lib/integrations/push";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";

const schema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export async function GET() {
  return NextResponse.json({
    publicKey: vapidPublicKey(),
    configured: Boolean(vapidPublicKey()),
  });
}

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid push subscription");

  await savePushSubscription({
    userId: authz.user.id,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    userAgent: request.headers.get("user-agent") || undefined,
  });

  if (authz.user.tenantId) {
    await upsertIntegrationStatus({
      tenantId: authz.user.tenantId,
      provider: "PUSH",
      status: vapidPublicKey() ? "CONNECTED" : "PARTIAL",
      touched: true,
    });
  }

  return NextResponse.json({ ok: true });
}
