import { NextResponse } from "next/server";
import { forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { buildIcsEvent, googleCalendarUrl } from "@/lib/integrations/calendar";
import { canAccessApp } from "@/lib/rbac";

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canAccessApp(authz.user.role)) return forbidden();

  const url = new URL(request.url);
  const visitId = url.searchParams.get("visitId");
  const format = url.searchParams.get("format") || "ics";

  if (!visitId) {
    return NextResponse.json({ error: "visitId required" }, { status: 400 });
  }

  const visit = await prisma.siteVisit.findFirst({
    where: {
      id: visitId,
      projectLead: { tenantId: authz.user.tenantId },
    },
    include: {
      project: true,
      projectLead: { include: { contact: true } },
    },
  });
  if (!visit) return notFound("Visit not found");
  if (
    authz.user.role === "TELECALLER" &&
    visit.userId !== authz.user.id &&
    visit.projectLead.assignedToId !== authz.user.id
  ) {
    return forbidden();
  }

  const startsAt = visit.scheduledAt;
  const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
  const title = `Site visit · ${visit.project.name} · ${visit.projectLead.contact.fullName}`;
  const description = `PropOS site visit (${visit.status})`;
  const location = [visit.project.address, visit.project.city].filter(Boolean).join(", ");

  if (format === "google") {
    return NextResponse.json({
      url: googleCalendarUrl({ title, details: description, location, startsAt, endsAt }),
    });
  }

  const ics = buildIcsEvent({
    uid: visit.id,
    title,
    description,
    location,
    startsAt,
    endsAt,
    organizerEmail: authz.user.email,
  });

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="visit-${visit.id}.ics"`,
    },
  });
}
