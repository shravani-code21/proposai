import { NextResponse } from "next/server";
import { badRequest, forbidden, notFound, requireApiUser } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { canSwitchProject } from "@/lib/rbac";
import { ACTIVE_PROJECT_COOKIE } from "@/lib/project-context";

export async function POST(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  if (!authz.user.tenantId || !canSwitchProject(authz.user.role)) return forbidden();

  const body = (await request.json().catch(() => null)) as { projectId?: string } | null;
  const projectId = body?.projectId?.trim();
  if (!projectId) return badRequest("projectId required");

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      tenantId: authz.user.tenantId,
    },
  });
  if (!project) return notFound("Project not found");

  const res = NextResponse.json({ ok: true, projectId: project.id, name: project.name });
  res.cookies.set(ACTIVE_PROJECT_COOKIE, project.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}

export async function DELETE(request: Request) {
  const authz = await requireApiUser(request, { mutate: true });
  if (!authz.ok) return authz.response;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACTIVE_PROJECT_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
