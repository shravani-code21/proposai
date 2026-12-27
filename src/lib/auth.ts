import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "@/lib/auth.config";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { isRole } from "@/lib/rbac";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const RECHECK_MS = 2 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // Node-only: pick up deactivation and role changes without waiting for the JWT to expire.
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      if (params.user || !token.id) return token;
      const checkedAt = typeof token.checkedAt === "number" ? token.checkedAt : 0;
      if (Date.now() - checkedAt < RECHECK_MS) return token;
      try {
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { isActive: true, role: true, fullName: true, tenantId: true },
        });
        if (!fresh?.isActive || !isRole(fresh.role)) return null;
        token.role = fresh.role;
        token.fullName = fresh.fullName;
        token.tenantId = fresh.tenantId;
        token.checkedAt = Date.now();
      } catch (err) {
        // Keep the existing signed JWT on transient DB/TLS blips instead of logging out.
        console.warn("[PropOS auth] jwt recheck skipped:", err instanceof Error ? err.message : err);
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
        const limited = rateLimit(`login:${email.toLowerCase()}`, {
          limit: 50,
          windowMs: 15 * 60 * 1000,
        });
        if (!limited.ok) return null;

        const normalizedEmail = email.trim().toLowerCase();
        let user;
        try {
          user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
          });
        } catch (err) {
          console.warn(
            "[PropOS auth] transient DB error on login, retrying once:",
            err instanceof Error ? err.message : err,
          );
          user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
          });
        }

        if (!user?.isActive) {
          console.warn(`[PropOS auth] login failed (missing/inactive): ${normalizedEmail}`);
          return null;
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
          console.warn(`[PropOS auth] login failed (bad password): ${normalizedEmail}`);
          return null;
        }
        if (!isRole(user.role)) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.fullName,
          role: user.role,
          tenantId: user.tenantId,
          fullName: user.fullName,
        };
      },
    }),
  ],
});
