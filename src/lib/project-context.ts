import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseUserPrefs } from "@/lib/user-prefs";

export const ACTIVE_PROJECT_COOKIE = "propos_active_project";

export async function getActiveProjectId(): Promise<string | null> {
  const jar = await cookies();
  const cookieProjectId = jar.get(ACTIVE_PROJECT_COOKIE)?.value;
  if (cookieProjectId) return cookieProjectId;

  const session = await auth();
  const userId = session?.user?.id;
  const tenantId = session?.user?.tenantId;
  if (!userId || !tenantId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { preferences: true },
  });
  const { defaultProjectId } = parseUserPrefs(user?.preferences);
  if (!defaultProjectId) return null;

  const project = await prisma.project.findFirst({
    where: { id: defaultProjectId, tenantId },
    select: { id: true },
  });
  return project?.id ?? null;
}
