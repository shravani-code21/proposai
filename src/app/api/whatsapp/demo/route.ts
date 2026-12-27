import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { notifyRoles, notifyUsers } from "@/lib/integrations/notify";
import { isManagerRole, MANAGER_ROLES } from "@/lib/rbac";

const demoSchema = z.object({
  action: z.enum([
    "connect",
    "disconnect",
    "incoming_new",
    "incoming_reply",
  ]),
  leadId: z.string().optional(),
  text: z.string().max(1000).optional(),
});

const DEMO_NEW_PROSPECTS = [
  { name: "Kavya Deshpande", phone: "+919823011001", text: "Hi, I saw your ad for Green Valley Residences. Can you share the 2 BHK price & brochure?" },
  { name: "Pratik Joshi", phone: "+919823011002", text: "Hello! Is possession available next year? Looking for a 3 BHK east-facing flat." },
  { name: "Meghna Kapoor", phone: "+919823011003", text: "Hi team, interested in Skyline Commercial office space around 1200 sq ft." },
  { name: "Nitin Agarwal", phone: "+919823011004", text: "Can we schedule a site visit this Saturday morning? Please send location pin." },
  { name: "Aishwarya Nair", phone: "+919823011005", text: "Please share payment plan and RERA details on WhatsApp." },
];

const DEMO_REPLIES = [
  "Thanks for the details! What is the all-inclusive price including parking?",
  "Can you send the floor plan PDF for 3 BHK?",
  "Sounds good, please call me tomorrow around 11:30 AM.",
  "Are home loans pre-approved with HDFC or SBI?",
  "Great, I will discuss with family and visit this weekend.",
];

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !isManagerRole(authz.user.role)) return forbidden();

  const parsed = demoSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid demo action");

  const tenantId = authz.user.tenantId;

  if (parsed.data.action === "connect") {
    const connectedAt = new Date().toISOString();
    await upsertIntegrationStatus({
      tenantId,
      provider: "WHATSAPP",
      status: "DEMO_CONNECTED",
      lastError: null,
      configJson: JSON.stringify({
        mode: "demo",
        phoneNumber: "919820000000",
        displayName: "PropOS Demo WhatsApp",
        connectedAt,
      }),
      touched: true,
    });
    return NextResponse.json({
      ok: true,
      status: "connected",
      isDemo: true,
      phoneNumber: "919820000000",
      displayName: "PropOS Demo WhatsApp",
      connectedAt,
      qrDataUrl: null,
      lastError: null,
    });
  }

  if (parsed.data.action === "disconnect") {
    await upsertIntegrationStatus({
      tenantId,
      provider: "WHATSAPP",
      status: "DISCONNECTED",
      lastError: null,
      configJson: null,
    });
    return NextResponse.json({
      ok: true,
      status: "disconnected",
      isDemo: true,
      phoneNumber: null,
      displayName: null,
      connectedAt: null,
      qrDataUrl: null,
      lastError: null,
    });
  }

  if (parsed.data.action === "incoming_new") {
    const project =
      (await prisma.project.findFirst({
        where: { tenantId, status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      })) ??
      (await prisma.project.findFirst({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      }));
    if (!project) return badRequest("Create a project first");

    const seedCount = await prisma.contact.count({
      where: { tenantId, source: "WHATSAPP_DEMO" },
    });
    const pick = DEMO_NEW_PROSPECTS[seedCount % DEMO_NEW_PROSPECTS.length];
    const suffix = String(Date.now()).slice(-4);
    const phone =
      seedCount < DEMO_NEW_PROSPECTS.length
        ? pick.phone
        : `+9198230${String(12000 + seedCount).padStart(5, "0")}`;
    const fullName =
      seedCount < DEMO_NEW_PROSPECTS.length ? pick.name : `${pick.name} (${suffix})`;

    const contact = await prisma.contact.create({
      data: {
        tenantId,
        fullName,
        phone,
        source: "WHATSAPP_DEMO",
      },
    });

    const lead = await prisma.projectLead.create({
      data: {
        tenantId,
        projectId: project.id,
        contactId: contact.id,
        assignedToId: null, // Always lands in Unassigned Manager Queue!
        stage: "NEW",
        source: "WHATSAPP",
        callStatus: "OPEN",
        notes: "Demo incoming WhatsApp inquiry (unassigned queue).",
        lastContactAt: new Date(),
      },
    });

    const bodyText = parsed.data.text?.trim() || pick.text;
    const message = await prisma.whatsAppMessage.create({
      data: {
        tenantId,
        projectLeadId: lead.id,
        direction: "INBOUND",
        type: "TEXT",
        body: bodyText,
        externalId: `wademo:${Date.now()}-${suffix}`,
        status: "DELIVERED",
        readByAgentAt: null,
      },
    });

    await notifyRoles({
      tenantId,
      roles: MANAGER_ROLES,
      type: "lead-unassigned",
      title: `New WhatsApp lead · ${fullName}`,
      body: `${bodyText.slice(0, 120)} · Assign a caller from /whatsapp.`,
      href: `/whatsapp?lead=${lead.id}`,
    });

    return NextResponse.json({
      ok: true,
      leadId: lead.id,
      contactName: fullName,
      messageId: message.id,
    });
  }

  // action === "incoming_reply"
  if (!parsed.data.leadId) return badRequest("leadId is required");
  const lead = await prisma.projectLead.findFirst({
    where: { id: parsed.data.leadId, tenantId },
    include: { contact: { select: { fullName: true } } },
  });
  if (!lead) return notFound("Lead not found");

  const existingCount = await prisma.whatsAppMessage.count({
    where: { tenantId, projectLeadId: lead.id, direction: "INBOUND" },
  });
  const bodyText =
    parsed.data.text?.trim() || DEMO_REPLIES[existingCount % DEMO_REPLIES.length];

  const message = await prisma.whatsAppMessage.create({
    data: {
      tenantId,
      projectLeadId: lead.id,
      direction: "INBOUND",
      type: "TEXT",
      body: bodyText,
      externalId: `wademo:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: "DELIVERED",
      readByAgentAt: null,
    },
  });

  await prisma.projectLead.update({
    where: { id: lead.id },
    data: { lastContactAt: message.createdAt },
  });

  if (lead.assignedToId) {
    await notifyUsers({
      tenantId,
      userIds: [lead.assignedToId],
      type: "lead-assign",
      title: `WhatsApp · ${lead.contact.fullName}`,
      body: bodyText.slice(0, 140),
      href: `/whatsapp?lead=${lead.id}`,
    });
  }

  return NextResponse.json({
    ok: true,
    message: {
      id: message.id,
      direction: message.direction,
      type: message.type,
      body: message.body,
      mediaUrl: null,
      mediaName: null,
      mimeType: null,
      status: message.status,
      senderName: null,
      createdAt: message.createdAt.toISOString(),
    },
  });
}
