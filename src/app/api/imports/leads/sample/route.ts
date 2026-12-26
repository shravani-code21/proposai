import { NextResponse } from "next/server";
import { forbidden, requireApiUser } from "@/lib/api-auth";
import { isManagerOpsRole } from "@/lib/lead-scope";
import { buildSampleWorkbook } from "@/lib/spreadsheet";

export async function GET(request: Request) {
  const authz = await requireApiUser(request);
  if (!authz.ok) return authz.response;
  if (!isManagerOpsRole(authz.user.role)) return forbidden();

  const buffer = await buildSampleWorkbook();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="propos-lead-import-sample.xlsx"',
    },
  });
}
