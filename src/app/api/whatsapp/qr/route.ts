import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { isManagerRole } from "@/lib/rbac";
import {
  connectWaQr,
  disconnectWaQr,
  getWaEffectiveState,
} from "@/lib/integrations/wa-qr";

const actionSchema = z.object({
  action: z.enum(["connect", "disconnect", "logout"]),
});

/** Check QR-linked WhatsApp connection status (managers/admins see full QR image). */
export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();

  const state = await getWaEffectiveState(authz.user.tenantId);
  const manager = isManagerRole(authz.user.role);

  return NextResponse.json({
    status: state.status,
    connectedAt: state.connectedAt,
    displayName: state.displayName,
    isDemo: Boolean(state.isDemo),
    phoneNumber: manager ? state.phoneNumber : null,
    qrDataUrl: manager ? state.qrDataUrl : null,
    lastError: manager ? state.lastError : null,
  });
}

/** Connect, disconnect, or logout the single tenant WhatsApp QR session (Manager/Admin only). */
export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !isManagerRole(authz.user.role)) return forbidden();

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("action must be connect, disconnect, or logout");

  if (parsed.data.action === "connect") {
    const state = await connectWaQr(authz.user.tenantId);
    return NextResponse.json(state);
  }

  const state = await disconnectWaQr(authz.user.tenantId, parsed.data.action === "logout");
  return NextResponse.json(state);
}
