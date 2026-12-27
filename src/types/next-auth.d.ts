import type { DefaultSession } from "next-auth";
import type { Role } from "@/lib/rbac";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      tenantId: string | null;
      fullName: string;
      needsPasswordChange?: boolean;
      profileIncomplete?: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    role: Role;
    tenantId: string | null;
    fullName: string;
    needsPasswordChange?: boolean;
    profileIncomplete?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role;
    tenantId: string | null;
    fullName: string;
    needsPasswordChange?: boolean;
    profileIncomplete?: boolean;
    checkedAt?: number;
  }
}