import { z } from "zod";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required.")
  .max(254, "Email is too long.")
  .toLowerCase()
  .refine((v) => EMAIL_REGEX.test(v), "Enter a valid email address (e.g. name@company.com).");

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordCheck = {
  id: "length" | "upper" | "lower" | "number" | "symbol";
  label: string;
  passed: boolean;
};

export function evaluatePassword(password: string): {
  checks: PasswordCheck[];
  score: number; // 0..5
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  valid: boolean;
} {
  const checks: PasswordCheck[] = [
    { id: "length", label: `At least ${PASSWORD_MIN_LENGTH} characters`, passed: password.length >= PASSWORD_MIN_LENGTH },
    { id: "upper", label: "One uppercase letter (A–Z)", passed: /[A-Z]/.test(password) },
    { id: "lower", label: "One lowercase letter (a–z)", passed: /[a-z]/.test(password) },
    { id: "number", label: "One number (0–9)", passed: /\d/.test(password) },
    { id: "symbol", label: "One symbol (!@#$…)", passed: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter((c) => c.passed).length;
  const label =
    password.length < PASSWORD_MIN_LENGTH
      ? "Too short"
      : score <= 2
        ? "Weak"
        : score === 3
          ? "Fair"
          : score === 4
            ? "Good"
            : "Strong";
  const valid =
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password);
  return { checks, score, label, valid };
}

export const strongPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`)
  .refine((v) => /[A-Za-z]/.test(v), "Password must include at least one letter.")
  .refine((v) => /\d/.test(v), "Password must include at least one number.");

export const phoneSchema = z
  .string()
  .trim()
  .max(32, "Phone number is too long.")
  .refine(
    (v) => v === "" || /^\+?[\d\s\-()]{7,20}$/.test(v),
    "Enter a valid phone number (7–20 digits).",
  );

export function validateEmailClient(value: string): string | null {
  const res = emailSchema.safeParse(value);
  return res.success ? null : (res.error.issues[0]?.message ?? "Enter a valid email address.");
}

export function safeInternalPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  return raw;
}
