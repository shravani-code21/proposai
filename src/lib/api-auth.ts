import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isRole, type Role } from "@/lib/rbac";
import { assertSameOrigin } from "@/lib/security";

export type ApiUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  tenantId: string | null;
};

export type ApiAuthResult =
  | { ok: true; user: ApiUser }
  | { ok: false; response: NextResponse };

/** Authenticate API callers. Mutating routes should pass `{ mutate: true }` for origin checks. */
export async function requireApiUser(
  request: Request,
  options?: { mutate?: boolean },
): Promise<ApiAuthResult> {
  if (options?.mutate) {
    const originBlock = assertSameOrigin(request);
    if (originBlock) return { ok: false, response: originBlock };
  }

  const session = await auth();
  if (!session?.user?.id || !session.user.email || !isRole(session.user.role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return {
    ok: true,
    user: {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: session.user.role,
      tenantId: session.user.tenantId ?? null,
    },
  };
}

export function forbidden(message = "Forbidden") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function badRequest(message = "Invalid payload") {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}
