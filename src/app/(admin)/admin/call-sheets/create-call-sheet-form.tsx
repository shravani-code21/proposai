"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type DuplicateEntry = {
  fullName: string;
  phone: string;
  activeWith: string;
};

type SplitSummaryItem = {
  callerId: string;
  callerName: string;
  sheetId: string;
  sheetName: string;
  count: number;
};

type CreateResult = {
  sheet?: { id: string; name: string };
  sheets?: { id: string; name: string; _count?: { items: number } }[];
  batchId?: string;
  splitSummary?: SplitSummaryItem[];
  skippedDuplicates?: DuplicateEntry[];
  error?: string;
};

function todayDateInput() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function CreateCallSheetForm({
  projects,
  callers,
}: {
  projects: { id: string; name: string }[];
  callers: { id: string; fullName: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [allottedDate, setAllottedDate] = useState(todayDateInput);
  const [distribution, setDistribution] = useState<"single" | "auto">("single");
  const [assignedToId, setAssignedToId] = useState(callers[0]?.id ?? "");
  const [selectedCallerIds, setSelectedCallerIds] = useState<string[]>(() =>
    callers.map((c) => c.id),
  );
  const [limit, setLimit] = useState("50");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("");
  const [possibleBuyersOnly, setPossibleBuyersOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateResult | null>(null);

  function toggleCaller(id: string) {
    setSelectedCallerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const orderedSelectedCallerIds = callers
    .map((c) => c.id)
    .filter((id) => selectedCallerIds.includes(id));

  const parsedLimit = Math.max(1, Number(limit) || 50);
  const perCallerEstimate =
    orderedSelectedCallerIds.length > 0
      ? Math.round(parsedLimit / orderedSelectedCallerIds.length)
      : null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);

    const res = await fetch("/api/call-sheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        projectId,
        allottedDate,
        ...(distribution === "auto"
          ? { assignedToIds: orderedSelectedCallerIds }
          : { assignedToId: assignedToId || null }),
        description,
        includeOpenOnly: true,
        source: source || null,
        possibleBuyersOnly,
        limit: parsedLimit,
      }),
    });
    setBusy(false);
    const data = (await res.json().catch(() => null)) as CreateResult | null;
    if (!res.ok || !data?.sheet) {
      setError(data?.error ?? "Could not create call sheet");
      if (data?.skippedDuplicates?.length) {
        setResult({ skippedDuplicates: data.skippedDuplicates });
      }
      return;
    }

    const hasMultipleSheets =
      (data.sheets?.length ?? 0) > 1 || (data.splitSummary?.length ?? 0) > 0;
    const hasSkipped = (data.skippedDuplicates?.length ?? 0) > 0;

    if (hasMultipleSheets || hasSkipped) {
      setResult(data);
      router.refresh();
      return;
    }

    router.push(`/call-sheets/${data.sheet.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="panel space-y-3 p-4">
      <div>
        <h2 className="text-base font-semibold text-ink">Create calling sheet</h2>
        <p className="text-sm text-muted">
          Pull open leads into a sheet and assign a telecaller or auto-share across your team.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Sheet name</span>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Morning dial — Green Valley"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Allotment date</span>
          <Input
            type="date"
            value={allottedDate}
            onChange={(e) => setAllottedDate(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Project</span>
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Distribution</span>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-bg p-1">
            <button
              type="button"
              onClick={() => setDistribution("single")}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                distribution === "single"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Single caller / pool
            </button>
            <button
              type="button"
              onClick={() => setDistribution("auto")}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                distribution === "auto"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Auto-share equally
            </button>
          </div>
        </div>

        {distribution === "single" ? (
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-muted">Assign to</span>
            <Select value={assignedToId} onChange={(e) => setAssignedToId(e.target.value)}>
              <option value="">Unassigned pool</option>
              {callers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </Select>
          </label>
        ) : (
          <div className="space-y-2 rounded-xl border border-border bg-bg p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted">
                  Auto-share equally across callers
                </span>
                {orderedSelectedCallerIds.length > 0 ? (
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-ink">
                    {parsedLimit} leads ÷ {orderedSelectedCallerIds.length} callers = ~
                    {perCallerEstimate} each
                  </span>
                ) : (
                  <span className="rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-medium text-warning">
                    Select at least 1 caller
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSelectedCallerIds(callers.map((c) => c.id))}
                  className="text-accent-ink hover:underline"
                >
                  Select All
                </button>
                <span className="text-border-strong">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedCallerIds([])}
                  className="text-muted hover:text-ink hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {callers.map((caller, index) => {
                const checked = selectedCallerIds.includes(caller.id);
                return (
                  <label
                    key={caller.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm transition ${
                      checked
                        ? "border-accent bg-accent-soft/60 text-ink"
                        : "border-border bg-surface text-muted"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCaller(caller.id)}
                      className="h-4 w-4 rounded border-border"
                    />
                    <span className="truncate font-medium">
                      {index + 1}. {caller.fullName}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Lead count</span>
          <Input
            type="number"
            min={1}
            max={500}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Source filter</span>
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All sources</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="GOOGLE_ADS">Google Ads</option>
            <option value="WEBSITE">Website</option>
            <option value="COLD_CALL">Cold call</option>
            <option value="REFERRAL">Referral</option>
            <option value="CHANNEL_PARTNER">Channel partner</option>
            <option value="PORTAL_99ACRES">99acres</option>
            <option value="WALK_IN">Walk-in</option>
          </Select>
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={possibleBuyersOnly}
            onChange={(e) => setPossibleBuyersOnly(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          <span className="text-xs font-medium text-muted">Possible buyers only</span>
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-muted">Notes</span>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Focus on Meta leads, push site visits"
          />
        </label>
      </div>

      {result ? (
        <div className="space-y-2 rounded-xl border border-border bg-bg p-3 text-[13px]">
          {result.splitSummary?.length ? (
            <div>
              <p className="font-semibold text-success">
                Auto-shared across {result.splitSummary.length} caller
                {result.splitSummary.length === 1 ? "" : "s"}
              </p>
              <ul className="mt-1.5 space-y-1">
                {result.splitSummary.map((item) => (
                  <li
                    key={item.sheetId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5"
                  >
                    <span className="text-ink">
                      <span className="font-medium">{item.callerName}</span> · {item.count} lead
                      {item.count === 1 ? "" : "s"}
                    </span>
                    <Link
                      href={`/call-sheets/${item.sheetId}`}
                      className="text-xs font-medium text-accent-ink hover:underline"
                    >
                      Open {item.sheetName}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : result.sheets?.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-success">
                Created {result.sheets[0].name}
              </span>
              <Link
                href={`/call-sheets/${result.sheets[0].id}`}
                className="text-xs font-medium text-accent-ink hover:underline"
              >
                Open call sheet
              </Link>
            </div>
          ) : null}

          {result.skippedDuplicates?.length ? (
            <div className="rounded-lg border border-warning/30 bg-warning-bg p-2.5 text-xs">
              <p className="font-semibold text-warning">
                Skipped {result.skippedDuplicates.length} duplicate lead
                {result.skippedDuplicates.length === 1 ? "" : "s"} already active with other
                callers:
              </p>
              <ul className="mt-1 space-y-0.5 text-ink">
                {result.skippedDuplicates.slice(0, 10).map((dup, i) => (
                  <li key={`${dup.phone}-${i}`}>
                    {dup.fullName} ({dup.phone}) — active with {dup.activeWith}
                  </li>
                ))}
                {result.skippedDuplicates.length > 10 ? (
                  <li className="text-muted">
                    +{result.skippedDuplicates.length - 10} more skipped
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <Button
        type="submit"
        variant="accent"
        disabled={
          busy ||
          !projectId ||
          (distribution === "auto" && orderedSelectedCallerIds.length === 0)
        }
      >
        {busy ? "Creating…" : "Create call sheet"}
      </Button>
    </form>
  );
}
