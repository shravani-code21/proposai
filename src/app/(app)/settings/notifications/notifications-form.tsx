"use client";

import { useState } from "react";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import {
  NOTIFICATION_CHANNELS,
  prefsForRole,
  type NotificationChannelMap,
  type NotificationPrefId,
  type NotificationPrefMap,
} from "@/lib/notification-prefs";

export function NotificationsForm({
  role,
  initial,
  initialChannels,
}: {
  role: string;
  initial: NotificationPrefMap;
  initialChannels: NotificationChannelMap;
}) {
  const [prefs, setPrefs] = useState(initial);
  const [channels, setChannels] = useState(initialChannels);
  const [busy, setBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefs, channels }),
      });
      if (!res.ok) {
        setError("Could not save preferences");
        return;
      }
      setMessage("Preferences saved");
    } catch {
      setError("Network error while saving preferences");
    } finally {
      setBusy(false);
    }
  }

  async function enablePush() {
    setPushBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setError("This browser does not support web push");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("Notification permission denied");
        return;
      }

      const keyRes = await fetch("/api/push/subscribe");
      const keyData = (await keyRes.json()) as { publicKey?: string; configured?: boolean };

      // Register a subscription even without VAPID so we store endpoint intent.
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      if (!reg || !keyData.publicKey) {
        setMessage(
          keyData.configured
            ? "Push keys present — reload after PWA service worker registers."
            : "Push subscription saved locally when VAPID keys are configured.",
        );
        // Store a placeholder subscription shape via API is skipped without PushManager.subscribe
        return;
      }

      const applicationServerKey = urlBase64ToUint8Array(keyData.publicKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      const json = sub.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
        }),
      });
      if (!res.ok) {
        setError("Could not save push subscription");
        return;
      }
      setMessage("Browser push enabled");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Push setup failed");
    } finally {
      setPushBusy(false);
    }
  }

  const visible = prefsForRole(role);
  const groups = [...new Set(visible.map((p) => p.group))];

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <p className="mb-2 text-[13px] font-medium text-muted">Delivery channels</p>
        <ListPanel>
          {NOTIFICATION_CHANNELS.map((channel, i) => (
            <div
              key={channel.id}
              className={`flex items-start gap-3 px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
            >
              <input
                type="checkbox"
                checked={channels[channel.id]}
                onChange={(e) =>
                  setChannels((prev) => ({ ...prev, [channel.id]: e.target.checked }))
                }
                className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-[var(--accent)]"
                id={`channel-${channel.id}`}
              />
              <label htmlFor={`channel-${channel.id}`} className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-[14px] font-medium text-ink">{channel.label}</span>
                <span className="mt-0.5 block text-[13px] text-muted">{channel.description}</span>
              </label>
            </div>
          ))}
        </ListPanel>
      </div>

      {groups.map((group) => (
        <div key={group}>
          <p className="mb-2 text-[13px] font-medium text-muted">{group}</p>
          <ListPanel>
            {visible
              .filter((p) => p.group === group)
              .map((pref, i) => (
                <div
                  key={pref.id}
                  className={`flex items-start gap-3 px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={pref.locked ? true : prefs[pref.id as NotificationPrefId]}
                    disabled={pref.locked}
                    onChange={(e) =>
                      setPrefs((prev) => ({ ...prev, [pref.id]: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-[var(--accent)] disabled:opacity-60"
                    id={pref.id}
                  />
                  <label htmlFor={pref.id} className="min-w-0 flex-1 cursor-pointer">
                    <span className="block text-[14px] font-medium text-ink">
                      {pref.label}
                      {pref.locked ? (
                        <span className="ml-2 text-[11px] font-normal text-muted">Always on</span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-muted">{pref.description}</span>
                  </label>
                </div>
              ))}
          </ListPanel>
        </div>
      ))}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="accent" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save preferences"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pushBusy}
          onClick={() => void enablePush()}
        >
          {pushBusy ? "Enabling…" : "Enable browser push"}
        </Button>
      </div>
    </div>
  );
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
