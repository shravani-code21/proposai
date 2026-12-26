import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { isManagerRole } from "@/lib/rbac";
import { readCallRecording, recordingApiUrl } from "@/lib/integrations/recordings";

/** Stream a stored call recording with HTTP Range support for mobile seeking. */
export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (authz.user.role === "BUYER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const key = new URL(request.url).searchParams.get("key")?.trim();
  if (!key) {
    return NextResponse.json({ error: "key required" }, { status: 400 });
  }

  const expectedUrl = recordingApiUrl(key);
  const log = await prisma.callLog.findFirst({
    where: {
      recordingUrl: expectedUrl,
      projectLead: { tenantId: authz.user.tenantId },
    },
    include: {
      projectLead: { select: { assignedToId: true } },
    },
  });

  if (!log) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const canListen =
    isManagerRole(authz.user.role) ||
    log.userId === authz.user.id ||
    log.projectLead.assignedToId === authz.user.id;
  if (!canListen) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { bytes, size, mimeType } = await readCallRecording(key);
    const range = request.headers.get("range");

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
              "Content-Type": mimeType,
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
        "Content-Type": mimeType,
        "Accept-Ranges": "bytes",
        "Content-Length": String(size),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Recording file missing" }, { status: 404 });
  }
}
