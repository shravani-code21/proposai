"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPanel } from "@/components/patterns/section";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { DefaultFollowUp, DialMode, UserPreferences } from "@/lib/user-prefs";

type ProjectOption = {
  id: string;
  name: string;
  city: string | null;
};

const TIMEZONES = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST, UTC+5:30)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST, UTC+4:00)" },
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT, UTC+8:00)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
];

export function PreferencesForm({
  initial,
  projects,
}: {
  initial: UserPreferences;
  projects: ProjectOption[];
}) {
  const router = useRouter();
  const [defaultProjectId, setDefaultProjectId] = useState(initial.defaultProjectId ?? "");
  const [dialMode, setDialMode] = useState<DialMode>(initial.dialMode);
  const [defaultFollowUp, setDefaultFollowUp] = useState<DefaultFollowUp>(initial.defaultFollowUp);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [compactTables, setCompactTables] = useState(initial.compactTables);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const timezoneOptions = TIMEZONES.some((tz) => tz.value === timezone)
    ? TIMEZONES
    : [{ value: timezone, label: timezone }, ...TIMEZONES];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    setBusy(true);

    try {
      const res = await fetch("/api/settings/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultProjectId: defaultProjectId || null,
          dialMode,
          defaultFollowUp,
          timezone,
          compactTables,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save preferences.");
        return;
      }
      setMessage("Preferences saved.");
      router.refresh();
    } catch {
      setError("Network error while saving preferences.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5">
      <ListPanel className="space-y-4 p-5 sm:p-6">
        <div className="space-y-1.5">
          <label htmlFor="pref-project" className="block text-[13px] font-medium text-ink">
            Default project
          </label>
          <Select
            id="pref-project"
            value={defaultProjectId}
            onChange={(e) => setDefaultProjectId(e.target.value)}
          >
            <option value="">All projects (no default)</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
                {project.city ? ` · ${project.city}` : ""}
              </option>
            ))}
          </Select>
          <p className="text-[12px] text-muted">
            Pre-selected project scope when you open your workspace.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pref-dialMode" className="block text-[13px] font-medium text-ink">
            Dial mode
          </label>
          <Select
            id="pref-dialMode"
            value={dialMode}
            onChange={(e) => setDialMode(e.target.value as DialMode)}
          >
            <option value="auto">Auto (use Exotel when configured, else tel:)</option>
            <option value="exotel">Exotel click-to-call</option>
            <option value="tel">Device phone app (tel:)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pref-followUp" className="block text-[13px] font-medium text-ink">
            Default follow-up
          </label>
          <Select
            id="pref-followUp"
            value={defaultFollowUp}
            onChange={(e) => setDefaultFollowUp(e.target.value as DefaultFollowUp)}
          >
            <option value="2h">In 2 hours</option>
            <option value="tomorrow">Tomorrow morning</option>
            <option value="2d">In 2 days</option>
            <option value="none">No automatic follow-up</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pref-timezone" className="block text-[13px] font-medium text-ink">
            Timezone
          </label>
          <Select
            id="pref-timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {timezoneOptions.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-start gap-3 border-t border-border pt-4">
          <input
            id="pref-compactTables"
            type="checkbox"
            checked={compactTables}
            onChange={(e) => setCompactTables(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-[var(--accent)]"
          />
          <label htmlFor="pref-compactTables" className="min-w-0 flex-1 cursor-pointer">
            <span className="block text-[14px] font-medium text-ink">Compact tables</span>
            <span className="mt-0.5 block text-[13px] text-muted">
              Use denser row spacing across leads, call sheets, and inventory tables.
            </span>
          </label>
        </div>
      </ListPanel>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}

      <div className="flex items-center gap-2">
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? "Saving…" : "Save preferences"}
        </Button>
      </div>
    </form>
  );
}
