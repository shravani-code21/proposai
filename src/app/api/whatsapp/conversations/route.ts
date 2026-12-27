import { NextResponse } from "next/server";
import { forbidden, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { getWaEffectiveState } from "@/lib/integrations/wa-qr";
import { canViewUnmaskedPhone, isManagerRole, maskPhone } from "@/lib/rbac";

/**
 * List WhatsApp conversations with strict per-caller privacy:
 * - Managers/Admins see ALL tenant conversations + Unassigned queue + caller filter.
 * - Callers / Field Sales / Post-Sales strictly see ONLY leads assigned to them.
 */
export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) return forbidden();
  if (authz.user.role === "BUYER" || authz.user.role === "EXTERNAL_CP") {
    return forbidden();
  }

  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") || "all"; // all | unread | unassigned
  const callerId = url.searchParams.get("callerId") || "";
  const search = (url.searchParams.get("q") || "").trim().toLowerCase();

  const manager = isManagerRole(authz.user.role);
  const unmasked = canViewUnmaskedPhone(authz.user.role);

  const whereLead: Record<string, unknown> = {
    tenantId: authz.user.tenantId,
  };

  if (!manager) {
    // Hard server-side isolation: non-managers NEVER see another user's customers or unassigned leads.
    whereLead.assignedToId = authz.user.id;
  } else if (filter === "unassigned") {
    whereLead.assignedToId = null;
  } else if (callerId) {
    whereLead.assignedToId = callerId;
  }

  const leads = await prisma.projectLead.findMany({
    where: whereLead,
    orderBy: [{ lastContactAt: "desc" }, { updatedAt: "desc" }],
    take: 250,
    include: {
      contact: { select: { fullName: true, phone: true } },
      project: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, fullName: true } },
      whatsappMessages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          body: true,
          type: true,
          direction: true,
          status: true,
          createdAt: true,
          mediaName: true,
        },
      },
      _count: {
        select: {
          whatsappMessages: {
            where: { direction: "INBOUND", readByAgentAt: null },
          },
        },
      },
    },
  });

  const rows = leads
    .map((l) => {
      const last = l.whatsappMessages[0] ?? null;
      const lastText = last
        ? last.body || (last.mediaName ? `📎 ${last.mediaName}` : `[${last.type.toLowerCase()}]`)
        : null;
      const unreadCount = l._count.whatsappMessages;
      return {
        leadId: l.id,
        contactName: l.contact.fullName,
        phone: unmasked ? l.contact.phone : maskPhone(l.contact.phone),
        projectId: l.project.id,
        projectName: l.project.name,
        stage: l.stage,
        assignedToId: l.assignedTo?.id ?? null,
        assignedToName: l.assignedTo?.fullName ?? null,
        unreadCount,
        lastMessage: lastText,
        lastDirection: last?.direction ?? null,
        lastStatus: last?.status ?? null,
        lastMessageAt: last?.createdAt.toISOString() ?? null,
        sortAt: last?.createdAt.getTime() ?? l.lastContactAt?.getTime() ?? 0,
      };
    })
    .filter((row) => {
      if (filter === "unread" && row.unreadCount === 0) return false;
      if (!search) return true;
      return (
        row.contactName.toLowerCase().includes(search) ||
        row.phone.toLowerCase().includes(search) ||
        row.projectName.toLowerCase().includes(search) ||
        (row.lastMessage ?? "").toLowerCase().includes(search)
      );
    })
    .sort((a, b) => {
      // Chats with real WhatsApp activity first, then unread, then recency.
      if (a.sortAt !== b.sortAt) return b.sortAt - a.sortAt;
      return b.unreadCount - a.unreadCount;
    });

  const wa = await getWaEffectiveState(authz.user.tenantId);

  return NextResponse.json({
    connectionStatus: wa.status,
    isDemo: Boolean(wa.isDemo),
    conversations: rows,
  });
}
