"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PASSWORD_MIN_LENGTH, safeInternalPath, validateEmailClient } from "@/lib/validation";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: "Incorrect email or password. Please check your details and try again.",
  AccessDenied: "Your account does not have access. Contact your administrator.",
  SessionRequired: "Please sign in to continue.",
  Configuration: "Sign-in is temporarily misconfigured. Please contact support.",
};

export function LoginForm() {
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error");
  const resetSuccess = searchParams.get("reset") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    urlError ? (AUTH_ERROR_MESSAGES[urlError] ?? "Sign-in failed. Please try again.") : null,
  );
  const [loading, setLoading] = useState(false);

  const emailError = emailTouched ? validateEmailClient(email) : null;
  const passwordError =
    passwordTouched && password.length === 0
      ? "Password is required."
      : passwordTouched && password.length < PASSWORD_MIN_LENGTH
        ? `Passwords are at least ${PASSWORD_MIN_LENGTH} characters.`
        : null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setEmailTouched(true);
    setPasswordTouched(true);
    setFormError(null);

    const eErr = validateEmailClient(email);
    if (eErr) {
      document.getElementById("email")?.focus();
      return;
    }
    if (!password) {
      document.getElementById("password")?.focus();
      return;
    }

    setLoading(true);
    const callbackUrl = safeInternalPath(searchParams.get("callbackUrl"), "/");
    try {
      const res = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        callbackUrl: `${window.location.origin}${callbackUrl}`,
        redirect: false,
      });
      if (!res || res.error) {
        setLoading(false);
        setFormError(
          res?.error && AUTH_ERROR_MESSAGES[res.error]
            ? AUTH_ERROR_MESSAGES[res.error]
            : "Incorrect email or password. Please check your details and try again.",
        );
        return;
      }

      // Check onboarding status so first-login users are prompted to update their password right away.
      try {
        const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
        const session = (await sessionRes.json().catch(() => null)) as {
          user?: { needsPasswordChange?: boolean; profileIncomplete?: boolean; role?: string };
        } | null;
        if (session?.user?.needsPasswordChange) {
          const isAppPortal =
            session.user.role !== "BUYER" && session.user.role !== "EXTERNAL_CP";
          if (isAppPortal) {
            window.location.assign("/settings/security?firstLogin=1");
            return;
          }
        }
      } catch {
        /* continue to default callback */
      }

      window.location.assign(callbackUrl);
    } catch {
      setLoading(false);
      setFormError("Unable to reach the server. Check your connection and try again.");
    }
  }

  return (
    <>
      <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1.5 text-sm text-muted">Sign in to your PropOS workspace.</p>

      {resetSuccess ? (
        <p className="mt-4 rounded-lg border border-success/30 bg-success-bg px-3 py-2 text-sm text-success">
          Password updated. Sign in with your new password.
        </p>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-xs font-medium text-muted">
            Work email
          </label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (formError) setFormError(null);
            }}
            onBlur={() => setEmailTouched(true)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "email-error" : undefined}
            placeholder="you@company.com"
            className={emailError ? "border-danger focus-visible:border-danger" : undefined}
            required
          />
          {emailError ? (
            <p id="email-error" role="alert" className="mt-1.5 text-xs text-danger">
              {emailError}
            </p>
          ) : null}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="password" className="text-xs font-medium text-muted">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs text-accent hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (formError) setFormError(null);
            }}
            onBlur={() => setPasswordTouched(true)}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? "password-error" : undefined}
            placeholder="Enter your password"
            className={passwordError ? "border-danger focus-visible:border-danger" : undefined}
            required
          />
          {passwordError ? (
            <p id="password-error" role="alert" className="mt-1.5 text-xs text-danger">
              {passwordError}
            </p>
          ) : null}
        </div>

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-bg px-3 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        ) : null}

        <Button type="submit" variant="accent" className="w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-muted">
        Account created by your admin? You&apos;ll be prompted to set a new password after signing in.
      </p>
    </>
  );
}
