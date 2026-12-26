import { emailFrom } from "@/lib/integrations/env";

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type SendEmailResult =
  | { ok: true; provider: "resend" | "log"; id?: string }
  | { ok: false; error: string };

/** Send transactional email via Resend, or log when unset (dev-friendly). */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const from = emailFrom();
  const apiKey = process.env.RESEND_API_KEY;

  if (apiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) {
        return { ok: false, error: data.message || `Resend HTTP ${res.status}` };
      }
      return { ok: true, provider: "resend", id: data.id };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Resend failed" };
    }
  }

  if (process.env.SMTP_HOST) {
    console.info(
      `[PropOS email] SMTP_HOST set — use RESEND_API_KEY for delivery. Logged: ${input.to} · ${input.subject}`,
    );
  } else {
    console.info(`[PropOS email] → ${input.to}\n${input.subject}\n${input.text || input.html}`);
  }

  return { ok: true, provider: "log" };
}

export function passwordResetEmailHtml(resetUrl: string, name: string) {
  return `
  <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#0a0a0a">
    <h1 style="font-size:20px;margin:0 0 12px">Reset your PropOS password</h1>
    <p style="color:#6b7280;font-size:14px;line-height:1.5">Hi ${escapeHtml(name)}, use the button below. This link expires in 1 hour.</p>
    <p style="margin:24px 0"><a href="${resetUrl}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px">Reset password</a></p>
    <p style="color:#9ca3af;font-size:12px;word-break:break-all">${escapeHtml(resetUrl)}</p>
  </div>`;
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
