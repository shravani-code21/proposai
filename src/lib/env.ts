import { z } from "zod";

const serverSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 characters"),
  AUTH_URL: z.string().url().optional(),
  NEXTAUTH_URL: z.string().url().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
});

let cached: z.infer<typeof serverSchema> | null = null;

/** Validate required server env once. Call from instrumentation or health. */
export function getServerEnv() {
  if (cached) return cached;
  const parsed = serverSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_URL: process.env.AUTH_URL || undefined,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL || undefined,
    NODE_ENV: process.env.NODE_ENV,
  });
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${msg}`);
  }
  if (
    process.env.NODE_ENV === "production" &&
    (parsed.data.AUTH_SECRET.includes("dev") ||
      parsed.data.AUTH_SECRET.includes("change-in-prod"))
  ) {
    throw new Error("AUTH_SECRET looks like a development placeholder — set a strong secret before launch.");
  }
  cached = parsed.data;
  return cached;
}

export function envHealth() {
  try {
    getServerEnv();
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Invalid environment",
    };
  }
}
