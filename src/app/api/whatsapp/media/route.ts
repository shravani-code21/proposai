import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerRole } from "@/lib/rbac";
import { readWaMedia, waMediaApiUrl } from "@/lib/integrations/wa-media";

/** Stream WhatsApp chat media with strict tenant + lead-owner access control. */
export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || authz.user.role === "BUYER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const key = new URL(request.url).searchParams.get("key")?.trim();
  if (!key) {
    return NextResponse.json({ error: "key required" }, { status: 400 });
  }

  const message = await prisma.whatsAppMessage.findFirst({
    where: {
      tenantId: authz.user.tenantId,
      mediaUrl: waMediaApiUrl(key),
    },
    include: {
      projectLead: { select: { assignedToId: true } },
    },
  });

  if (!message) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const allowed =
    isManagerRole(authz.user.role) ||
    message.projectLead.assignedToId === authz.user.id;
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { bytes, size, mimeType } = await readWaMedia(key);
    const range = request.headers.get("range");
    const contentType = message.mimeType || mimeType;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < size) {
          const chunk = bytes.subarray(start, end + 1);
          return new NextResponse(new Uint8Array(chunk), {
            status: 206,
            headers: {
              "Content-Type": contentType,
              "Content-Range": `bytes ${start}-${end}/${size}`,
              "Accept-Ranges": "bytes",
              "Content-Length": String(chunk.length),
              "Cache-Control": "private, max-age=3600",
            },
          });
        }
      }
    }

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${(message.mediaName || "file").replace(/"/g, "")}"`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(size),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing" }, { status: 404 });
  }
}
