import { prisma } from "@/lib/db";

export function startOfDay(input?: string | Date | null): Date {
  const d = input ? new Date(input) : new Date();
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setHours(0, 0, 0, 0);
    return fallback;
  }
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(input?: string | Date | null): Date {
  const d = startOfDay(input);
  d.setHours(23, 59, 59, 999);
  return d;
}

export type ActiveCallerTouch = {
  userId: string;
  fullName: string;
  projectId: string;
  projectName: string;
  leadId: string;
  sheetId?: string;
  sheetName?: string;
};

export type DuplicateContactInfo = {
  contactId: string;
  phone: string;
  fullName: string;
  touches: ActiveCallerTouch[];
  distinctCallers: number;
  isDuplicate: boolean;
};

/**
 * Find contacts/phones currently active (PENDING/OPEN sheet items or OPEN/IN_PROGRESS leads)
 * across one or more callers in a tenant. Used to prevent & highlight duplicate callers.
 */
export async function findDuplicateActiveCallers(
  tenantId: string,
  contactIds?: string[],
): Promise<Map<string, DuplicateContactInfo>> {
  const contactFilter = contactIds?.length ? { id: { in: contactIds } } : undefined;

  const [activeSheetItems, activeLeads] = await Promise.all([
    prisma.callSheetItem.findMany({
      where: {
        status: { in: ["PENDING", "OPEN"] },
        callSheet: {
          tenantId,
          status: { in: ["ACTIVE", "PAUSED"] },
          assignedToId: { not: null },
        },
        ...(contactFilter ? { projectLead: { contact: contactFilter } } : {}),
      },
      select: {
        callSheet: {
          select: {
            id: true,
            name: true,
            assignedToId: true,
            assignedTo: { select: { id: true, fullName: true } },
          },
        },
        projectLead: {
          select: {
            id: true,
            projectId: true,
            project: { select: { name: true } },
            contact: { select: { id: true, phone: true, fullName: true } },
          },
        },
      },
    }),
    prisma.projectLead.findMany({
      where: {
        tenantId,
        assignedToId: { not: null },
        callStatus: { in: ["OPEN", "IN_PROGRESS"] },
        ...(contactFilter ? { contact: contactFilter } : {}),
      },
      select: {
        id: true,
        projectId: true,
        assignedTo: { select: { id: true, fullName: true } },
        project: { select: { name: true } },
        contact: { select: { id: true, phone: true, fullName: true } },
      },
    }),
  ]);

  const byPhone = new Map<
    string,
    {
      contactIds: Set<string>;
      fullName: string;
      phone: string;
      touchesByKey: Map<string, ActiveCallerTouch>;
      callerIds: Set<string>;
    }
  >();

  const ensurePhone = (phone: string, contactId: string, fullName: string) => {
    let entry = byPhone.get(phone);
    if (!entry) {
      entry = {
        contactIds: new Set([contactId]),
        fullName,
        phone,
        touchesByKey: new Map(),
        callerIds: new Set(),
      };
      byPhone.set(phone, entry);
    } else {
      entry.contactIds.add(contactId);
    }
    return entry;
  };

  for (const item of activeSheetItems) {
    const assignee = item.callSheet.assignedTo;
    const contact = item.projectLead.contact;
    if (!assignee) continue;
    const entry = ensurePhone(contact.phone, contact.id, contact.fullName);
    entry.callerIds.add(assignee.id);
    const key = `${assignee.id}:${item.projectLead.projectId}:${item.callSheet.id}`;
    entry.touchesByKey.set(key, {
      userId: assignee.id,
      fullName: assignee.fullName,
      projectId: item.projectLead.projectId,
      projectName: item.projectLead.project.name,
      leadId: item.projectLead.id,
      sheetId: item.callSheet.id,
      sheetName: item.callSheet.name,
    });
  }

  for (const lead of activeLeads) {
    if (!lead.assignedTo) continue;
    const entry = ensurePhone(lead.contact.phone, lead.contact.id, lead.contact.fullName);
    entry.callerIds.add(lead.assignedTo.id);
    const hasSheetTouch = [...entry.touchesByKey.values()].some(
      (t) => t.userId === lead.assignedTo!.id && t.leadId === lead.id,
    );
    if (!hasSheetTouch) {
      const key = `${lead.assignedTo.id}:${lead.projectId}:lead`;
      entry.touchesByKey.set(key, {
        userId: lead.assignedTo.id,
        fullName: lead.assignedTo.fullName,
        projectId: lead.projectId,
        projectName: lead.project.name,
        leadId: lead.id,
      });
    }
  }

  const byContactId = new Map<string, DuplicateContactInfo>();
  for (const entry of byPhone.values()) {
    const touches = [...entry.touchesByKey.values()];
    const distinctCallers = entry.callerIds.size;
    const isDuplicate = distinctCallers > 1;
    for (const cid of entry.contactIds) {
      byContactId.set(cid, {
        contactId: cid,
        phone: entry.phone,
        fullName: entry.fullName,
        touches,
        distinctCallers,
        isDuplicate,
      });
    }
  }

  return byContactId;
}
