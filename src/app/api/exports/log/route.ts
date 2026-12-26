import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireApiUser } from "@/lib/api-auth";
import { notifyRoles } from "@/lib/integrations/notify";
import { audit } from "@/lib/workflow";

const ExportLogSchema = z.object({
  entityType: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(200),
  format: z.enum(["csv", "xlsx"]),
  rowCount: z.number().int().min(0).max(1_000_000),
});

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const user = authz.user;
  if (!user.tenantId) return forbidden();

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return badRequest("Invalid JSON payload");
  }

  const parsed = ExportLogSchema.safeParse(raw);
  if (!parsed.success) {
    return badRequest("Invalid export log payload");
  }

  const { entityType, label, format, rowCount } = parsed.data;

  await audit(user, entityType, "export", "EXPORT", {
    label,
    format,
    rowCount,
  });

  await notifyRoles({
    tenantId: user.tenantId,
    roles: ["SUPER_ADMIN", "DIRECTOR", "PROJECT_HEAD", "SALES_MANAGER"],
    type: "account-security",
    title: `Data exported · ${label}`,
    body: `${user.fullName} exported ${rowCount} ${rowCount === 1 ? "row" : "rows"} of ${entityType} (${format.toUpperCase()})`,
    href: "/admin/audit",
  });

  return NextResponse.json({ ok: true });
}
