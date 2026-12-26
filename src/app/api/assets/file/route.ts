import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/api-auth";
import { getAssetObject } from "@/lib/integrations/storage";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!key) return NextResponse.json({ error: "key required" }, { status: 400 });

  const asset = await prisma.projectAsset.findFirst({
    where: { storageKey: key },
  });
  if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (asset.visibility !== "PUBLIC") {
    const authz = await requireApiUser(request);
    if (!authz.ok) return authz.response;

    if (!authz.user.tenantId || asset.tenantId !== authz.user.tenantId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (authz.user.role === "BUYER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (
      (authz.user.role === "EXTERNAL_CP" || authz.user.role === "CP_MANAGER") &&
      asset.visibility === "INTERNAL"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  try {
    const bytes = await getAssetObject(key);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Disposition": `inline; filename="${asset.name.replace(/"/g, "")}"`,
        "Cache-Control":
          asset.visibility === "PUBLIC"
            ? "public, max-age=3600"
            : "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing" }, { status: 404 });
  }
}
