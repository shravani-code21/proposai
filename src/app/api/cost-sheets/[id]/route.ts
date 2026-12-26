import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { notifyUsers } from "@/lib/integrations/notify";
import { canApproveDiscount } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const schema = z.object({
  action: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional().nullable(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();
  if (!canApproveDiscount(user.role)) return forbidden("Only a project head or above can decide discounts");

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const { action, note } = parsed.data;

  const { id } = await ctx.params;
  const sheet = await prisma.costSheet.findFirst({
    where: { id, project: { tenantId: user.tenantId } },
  });
  if (!sheet) return notFound("Cost sheet not found");
  if (sheet.status !== "PENDING_APPROVAL") return badRequest("Cost sheet is not awaiting approval");

  await prisma.costSheet.update({
    where: { id },
    data: {
      status: action === "approve" ? "APPROVED" : "REJECTED",
      decidedById: user.id,
      decidedAt: new Date(),
      decisionNote: note || null,
    },
  });
  await audit(user, "cost_sheet", id, action.toUpperCase(), { note });

  await notifyUsers({
    tenantId: user.tenantId,
    userIds: [sheet.createdById],
    type: "approvals",
    title: `Discount ${action === "approve" ? "approved" : "rejected"} · ${sheet.name}`,
    body: `${formatCurrency(sheet.discount)} off · ${user.fullName}${note ? `: ${note}` : ""}`,
    href: "/cost-sheets",
  });

  return NextResponse.json({ ok: true });
}
