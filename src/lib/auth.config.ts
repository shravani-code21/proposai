import type { NextAuthConfig } from "next-auth";
import type { Role } from "@/lib/rbac";
import {
  canAccessAdmin,
  canAccessApp,
  canAccessBuyer,
  canAccessCp,
  canBrowseAllPortals,
  isRole,
} from "@/lib/rbac";
import { homeForRole } from "@/lib/nav";

function defaultPathForRole(role: Role): string {
  return homeForRole(role);
}

function roleFromAuth(auth: { user?: { role?: string }; role?: string } | null) {
  const role = auth?.user?.role ?? auth?.role;
  return isRole(role) ? role : null;
}

export const authConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 12, // 12 hours
    updateAge: 60 * 30, // refresh sliding window every 30m
  },
  trustHost: true,
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role as Role;
        token.tenantId = user.tenantId;
        token.fullName = user.fullName;
        token.needsPasswordChange = user.needsPasswordChange ?? false;
        token.profileIncomplete = user.profileIncomplete ?? false;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? token.sub ?? "";
        session.user.role = token.role as Role;
        session.user.tenantId = (token.tenantId as string | null) ?? null;
        session.user.fullName = (token.fullName as string) ?? session.user.name ?? "";
        session.user.needsPasswordChange = Boolean(token.needsPasswordChange);
        session.user.profileIncomplete = Boolean(token.profileIncomplete);
      }
      return session;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;

      // Public API surfaces — all other /api/* routes authenticate in handlers.
      if (
        pathname.startsWith("/api/auth") ||
        pathname.startsWith("/api/webhooks/") ||
        pathname === "/api/health" ||
        pathname === "/api/cron/tick" ||
        pathname === "/api/assets/share" ||
        pathname === "/api/assets/file" ||
        pathname.startsWith("/_next") ||
        pathname === "/favicon.ico" ||
        pathname === "/manifest.webmanifest" ||
        pathname === "/robots.txt" ||
        pathname === "/sw.js"
      ) {
        return true;
      }

      // API routes: require a session cookie; handlers still enforce RBAC + tenant.
      if (pathname.startsWith("/api/")) {
        if (!auth?.user) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        return true;
      }

      const role = roleFromAuth(auth as { user?: { role?: string }; role?: string } | null);

      if (
        pathname === "/login" ||
        pathname === "/forgot-password" ||
        pathname === "/reset-password"
      ) {
        if (pathname !== "/login") return true;
        if (role) {
          return Response.redirect(new URL(defaultPathForRole(role), request.nextUrl));
        }
        return true;
      }

      if (!auth?.user) {
        const login = new URL("/login", request.nextUrl);
        login.searchParams.set("callbackUrl", pathname);
        return Response.redirect(login);
      }

      if (!role) {
        return pathname === "/login" || Response.redirect(new URL("/login", request.nextUrl));
      }

      if (pathname.startsWith("/ai-caller")) {
        return Response.redirect(new URL("/home", request.nextUrl));
      }

      if (pathname.startsWith("/admin")) {
        return (
          canAccessAdmin(role) ||
          Response.redirect(new URL(defaultPathForRole(role), request.nextUrl))
        );
      }

      if (pathname.startsWith("/cp")) {
        return (
          canAccessCp(role) ||
          canBrowseAllPortals(role) ||
          Response.redirect(new URL(defaultPathForRole(role), request.nextUrl))
        );
      }

      if (pathname.startsWith("/buyer")) {
        return (
          canAccessBuyer(role) ||
          canBrowseAllPortals(role) ||
          Response.redirect(new URL(defaultPathForRole(role), request.nextUrl))
        );
      }

      // Lock buyers and external CPs into their portals. CP managers stay in the sales workspace.
      if (!canBrowseAllPortals(role) && (role === "BUYER" || role === "EXTERNAL_CP")) {
        return Response.redirect(new URL(defaultPathForRole(role), request.nextUrl));
      }

      return canAccessApp(role) || Response.redirect(new URL("/login", request.nextUrl));
    },
  },
} satisfies NextAuthConfig;
