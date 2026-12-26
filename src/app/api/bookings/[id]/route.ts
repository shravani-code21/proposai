import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { messageCustomer } from "@/lib/customer-messages";
import { prisma } from "@/lib/db";
import { notifyRoles, notifyUsers } from "@/lib/integrations/notify";
import { isManagerRole, MANAGER_ROLES } from "@/lib/rbac";
import { audit } from "@/lib/workflow";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm") }),
  z.object({ action: z.literal("cancel"), reason: z.string().min(3).max(500) }),
]);

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const input = parsed.data;

  const canConfirm = isManagerRole(user.role) || user.role === "ACCOUNTS";
  if (input.action === "confirm" ? !canConfirm : !isManagerRole(user.role)) {
    return forbidden(
      input.action === "confirm" ? "Managers or accounts confirm bookings" : "Only managers can cancel bookings",
    );
  }

  const { id } = await ctx.params;
  const booking = await prisma.booking.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      contact: true,
      project: { select: { name: true } },
      unit: { include: { tower: { select: { name: true } } } },
      projectLead: { select: { id: true, assignedToId: true, stage: true } },
    },
  });
  if (!booking) return notFound("Booking not found");

  const unitName = `${booking.unit.tower.name} · ${booking.unit.unitNumber}`;
  const now = new Date();

  if (input.action === "confirm") {
    if (booking.status !== "TOKEN_PENDING") return badRequest("Only token-pending bookings can be confirmed");
    await prisma.$transaction([
      prisma.booking.update({ where: { id }, data: { status: "BOOKED", confirmedAt: now } }),
      prisma.unit.update({ where: { id: booking.unitId }, data: { status: "BOOKED" } }),
      ...(booking.projectLead
        ? [
            prisma.projectLead.update({
              where: { id: booking.projectLead.id },
              data: { stage: "BOOKED", callStatus: "DONE", nextFollowUpAt: null },
            }),
          ]
        : []),
    ]);
  } else {
    if (booking.status === "CANCELLED") return badRequest("Booking is already cancelled");
    await prisma.$transaction([
      prisma.booking.update({
        where: { id },
        data: { status: "CANCELLED", cancelledAt: now, cancelReason: input.reason.trim() },
      }),
      prisma.unit.update({ where: { id: booking.unitId }, data: { status: "AVAILABLE" } }),
      ...(booking.projectLead && ["TOKEN", "BOOKED"].includes(booking.projectLead.stage)
        ? [
            prisma.projectLead.update({
              where: { id: booking.projectLead.id },
              data: { stage: "NEGOTIATION", callStatus: "IN_PROGRESS" },
            }),
          ]
        : []),
    ]);
  }

  await audit(user, "booking", id, input.action.toUpperCase(), input);

  const buyers = await prisma.user.findMany({
    where: {
      tenantId: user.tenantId,
      role: "BUYER",
      isActive: true,
      OR: [
        ...(booking.contact.email ? [{ email: booking.contact.email }] : []),
        { phone: booking.contact.phone },
      ],
    },
    select: { id: true },
  });

  const confirmed = input.action === "confirm";
  await notifyRoles({
    tenantId: user.tenantId,
    roles: [...MANAGER_ROLES, "ACCOUNTS"],
    alsoUserIds: [booking.salesExecutiveId, booking.projectLead?.assignedToId],
    excludeUserIds: [user.id],
    type: "booking-updates",
    title: `${confirmed ? "Booking confirmed" : "Booking cancelled"} · ${unitName}`,
    body: `${booking.contact.fullName} · ${booking.project.name}${booking.tokenNumber ? ` · ${booking.tokenNumber}` : ""}${
      confirmed ? "" : ` · ${input.reason}`
    } · by ${user.fullName}`,
    href: "/bookings",
  });

  if (buyers.length > 0) {
    await notifyUsers({
      tenantId: user.tenantId,
      userIds: buyers.map((b) => b.id),
      type: "booking-updates",
      title: confirmed ? `Your home ${unitName} is booked` : `Booking ${unitName} cancelled`,
      body: confirmed
        ? `${booking.project.name}. Welcome home! Track construction and documents in your portal.`
        : `${booking.project.name}. Your relationship manager will reach out.`,
      href: "/buyer/booking",
    });
  }

  if (confirmed) {
    await messageCustomer({
      tenantId: user.tenantId,
      phone: booking.contact.phone,
      template: "propos_booking_confirmed",
      params: [booking.contact.fullName, booking.project.name, unitName],
      entityType: "booking",
      entityId: id,
      action: "CUSTOMER_CONFIRMED",
      once: true,
    });
  }

  return NextResponse.json({ ok: true });
}
