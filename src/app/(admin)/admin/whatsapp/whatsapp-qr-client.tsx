"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Loader2,
  LogOut,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Unplug,
} from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { ListPanel } from "@/components/patterns/section";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { WaQrSnapshot } from "@/lib/integrations/wa-qr";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

function statusTone(status: WaQrSnapshot["status"]) {
  if (status === "connected") return "success" as const;
  if (status === "qr" || status === "connecting") return "warning" as const;
  if (status === "error") return "danger" as const;
  return "neutral" as const;
}

function statusLabel(status: WaQrSnapshot["status"]) {
  if (status === "connected") return "Connected";
  if (status === "qr") return "Scan QR code";
  if (status === "connecting") return "Connecting…";
  if (status === "error") return "Error";
  return "Disconnected";
}

export function WhatsAppQrClient({ initial }: { initial: WaQrSnapshot }) {
  const [state, setState] = useState<WaQrSnapshot>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Pause polling while displaying a static demo QR so it isn't cleared.
    if (state.status === "qr" && state.isDemo) return;
    const intervalMs =
      state.status === "qr" || state.status === "connecting" ? 2500 : 8000;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/whatsapp/qr", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as WaQrSnapshot;
        setState(data);
      } catch {
        // Ignore transient poll errors.
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [state.status, state.isDemo]);

  async function runDemoAction(action: "connect" | "disconnect") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/whatsapp/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => null)) as
        | (WaQrSnapshot & { error?: string })
        | null;
      if (!res.ok) {
        setError(data?.error || "Could not update demo WhatsApp connection");
        return;
      }
      if (data) setState(data);
    } catch {
      setError("Network error while contacting server");
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: "connect" | "disconnect" | "logout") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/whatsapp/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => null)) as
        | (WaQrSnapshot & { error?: string })
        | null;
      if (!res.ok) {
        setError(data?.error || "Could not update WhatsApp connection");
        return;
      }
      if (data) setState(data);
    } catch {
      setError("Network error while contacting server");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="WhatsApp QR Link"
        description="Connect 1 shared WhatsApp number so every caller chats privately with only their own assigned customers."
        actions={
          <Link
            href="/whatsapp"
            className={cn(buttonVariants({ variant: "accent", size: "sm" }))}
          >
            <MessageCircle className="mr-1.5 h-4 w-4" />
            Open inbox
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <ListPanel className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-success-bg text-success">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Linked device session
                </h2>
                <p className="text-xs text-muted">
                  Stored securely on this server in <code>.data/wa-session</code>
                </p>
              </div>
            </div>
            <Badge tone={statusTone(state.status)}>
              {state.isDemo && state.status === "connected"
                ? "Connected (Demo)"
                : state.isDemo && state.status === "qr"
                  ? "Demo QR ready"
                  : statusLabel(state.status)}
            </Badge>
          </div>

          <div className="mt-6 flex flex-col items-center justify-center text-center">
            {state.status === "connected" ? (
              <div className="w-full max-w-md rounded-2xl border border-success/25 bg-success-bg px-6 py-8">
                <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
                <p className="mt-3 text-base font-semibold text-ink">
                  WhatsApp is linked and active
                </p>
                <p className="mt-1 text-sm text-ink-soft">
                  {state.displayName ? `${state.displayName} · ` : ""}
                  {state.phoneNumber ? `+${state.phoneNumber}` : "Ready"}
                </p>
                {state.connectedAt ? (
                  <p className="mt-1 text-xs text-muted">
                    Connected {formatDate(state.connectedAt, "dd MMM yyyy, HH:mm")}
                  </p>
                ) : null}
              </div>
            ) : state.status === "qr" && state.qrDataUrl ? (
              <div className="space-y-4">
                <div className="inline-block rounded-2xl border border-border bg-white p-3 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={state.qrDataUrl}
                    alt="WhatsApp Link QR Code"
                    width={260}
                    height={260}
                    className="h-64 w-64 rounded-lg"
                  />
                </div>
                <div className="space-y-1 text-sm text-ink-soft">
                  <p className="font-medium text-ink">
                    {state.isDemo
                      ? "Demo QR generated — click Simulate phone scan below"
                      : "Open WhatsApp on your phone → Linked devices → Link a device"}
                  </p>
                  <p className="text-xs text-muted">
                    {state.isDemo
                      ? "Runs inside Vercel with persistent Postgres storage so you can demo multi-caller inbox & PDF sharing live."
                      : "Point your camera at this QR code. It refreshes automatically."}
                  </p>
                </div>
              </div>
            ) : state.status === "connecting" ? (
              <div className="py-12">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-accent" />
                <p className="mt-3 text-sm font-medium text-ink">
                  Generating QR / reconnecting to WhatsApp…
                </p>
              </div>
            ) : (
              <div className="max-w-md py-10">
                <QrCode className="mx-auto h-12 w-12 text-muted-2" />
                <p className="mt-3 text-sm font-medium text-ink">
                  No WhatsApp session active yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Click <strong>Generate QR code</strong> to link your single business number.
                  While unlinked, your team can still test the full private inbox UI.
                </p>
              </div>
            )}

            {state.lastError ? (
              <p className="mt-4 max-w-md rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning">
                {state.lastError}
              </p>
            ) : null}
            {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}

            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {state.status === "qr" && state.isDemo ? (
                <Button
                  type="button"
                  variant="accent"
                  disabled={busy}
                  onClick={() => runDemoAction("connect")}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  Simulate phone scan (Connect Demo)
                </Button>
              ) : null}

              {state.status !== "connected" ? (
                <Button
                  type="button"
                  variant={state.status === "qr" && state.isDemo ? "outline" : "accent"}
                  disabled={busy}
                  onClick={() => runAction("connect")}
                >
                  <RefreshCw className={cn("mr-1.5 h-4 w-4", busy && "animate-spin")} />
                  {state.status === "qr" ? "Refresh QR" : "Generate QR code"}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    state.isDemo ? runDemoAction("disconnect") : runAction("disconnect")
                  }
                >
                  <Unplug className="mr-1.5 h-4 w-4" />
                  {state.isDemo ? "Disconnect Demo" : "Pause session"}
                </Button>
              )}

              {!state.isDemo && (state.status !== "disconnected" || state.phoneNumber) ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => runAction("logout")}
                >
                  <LogOut className="mr-1.5 h-4 w-4 text-danger" />
                  Unlink &amp; logout
                </Button>
              ) : null}
            </div>
          </div>
        </ListPanel>

        <div className="space-y-4">
          <ListPanel className="space-y-3 p-5 text-sm">
            <h3 className="font-semibold text-ink">How privacy works</h3>
            <ul className="space-y-2 text-[13px] leading-relaxed text-ink-soft">
              <li>
                • <strong>1 shared number</strong> sends and receives all messages, PDFs,
                images, and voice notes.
              </li>
              <li>
                • <strong>Callers only see their own leads</strong> — enforced strictly on the
                server (never just hidden in UI).
              </li>
              <li>
                • <strong>Unknown new numbers</strong> automatically create an unassigned lead
                inside the <strong>Manager queue</strong> tab in{" "}
                <Link href="/whatsapp" className="font-medium text-accent hover:underline">
                  /whatsapp
                </Link>
                .
              </li>
              <li>
                • <strong>Managers</strong> can view all threads and assign/transfer any chat
                to a caller in one click.
              </li>
            </ul>
          </ListPanel>

          <ListPanel className="border-warning/30 bg-warning-bg p-5 text-[12px] leading-relaxed text-ink-soft">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-warning">
              <ShieldAlert className="h-4 w-4" />
              Important note about QR-linked WhatsApp
            </div>
            QR linking uses an unofficial WhatsApp Web session (<code>Baileys</code>). Avoid
            spam or mass cold blasts from this number, as WhatsApp can restrict numbers for
            bulk unsolicited messaging. Keep this server running 24/7 so incoming chats stay
            synced.
          </ListPanel>
        </div>
      </div>
    </>
  );
}
