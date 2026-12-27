import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "@/lib/auth.config";
import { prisma } from "@/lib/db";
import { logEvent } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { isRole } from "@/lib/rbac";

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

const RECHECK_MS = 2 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // Node-only: pick up deactivation, role changes, and onboarding flags.
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      if (params.user || !token.id) return token;
      const checkedAt = typeof token.checkedAt === "number" ? token.checkedAt : 0;
      if (Date.now() - checkedAt < RECHECK_MS) return token;
      try {
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: {
            isActive: true,
            role: true,
            fullName: true,
            tenantId: true,
            passwordChangedAt: true,
            profileEditedAt: true,
            phone: true,
          },
        });
        if (!fresh?.isActive || !isRole(fresh.role)) return null;
        token.role = fresh.role;
        token.fullName = fresh.fullName;
        token.tenantId = fresh.tenantId;
        token.needsPasswordChange = fresh.passwordChangedAt === null;
        token.profileIncomplete = !fresh.phone || fresh.profileEditedAt === null;
        token.checkedAt = Date.now();
      } catch (err) {
        // Keep the existing signed JWT on transient DB/TLS blips instead of logging out.
        logEvent("warn", "auth.jwt_recheck_skipped", {
          error: err instanceof Error ? err.message : "unknown",
        });
      }
      return token;
    },
  },
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;
        const normalizedEmail = email.trim().toLowerCase();
        const limited = rateLimit(`login:${normalizedEmail}`, {
          limit: 15,
          windowMs: 15 * 60 * 1000,
        });
        if (!limited.ok) {
          logEvent("warn", "auth.login_rate_limited", { email: normalizedEmail });
          return null;
        }

        let user;
        try {
          user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
          });
        } catch (err) {
          logEvent("warn", "auth.login_db_retry", {
            error: err instanceof Error ? err.message : "unknown",
          });
          user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
          });
        }

        if (!user?.isActive) {
          logEvent("warn", "auth.login_failed", { reason: "missing_or_inactive", email: normalizedEmail });
          return null;
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
          logEvent("warn", "auth.login_failed", { reason: "bad_password", email: normalizedEmail });
          return null;
        }
        if (!isRole(user.role)) return null;

        logEvent("info", "auth.login_ok", { userId: user.id, role: user.role });

        return {
          id: user.id,
          email: user.email,
          name: user.fullName,
          role: user.role,
          tenantId: user.tenantId,
          fullName: user.fullName,
          needsPasswordChange: user.passwordChangedAt === null,
          profileIncomplete: !user.phone || user.profileEditedAt === null,
        };
      },
    }),
  ],
});
