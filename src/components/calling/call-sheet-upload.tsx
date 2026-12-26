"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type PreviewRow = {
  fullName: string;
  phone: string;
  email: string | null;
  source: string;
  preferredUnit: string | null;
  budgetMax: number | null;
  notes: string | null;
};

type DuplicateEntry = {
  contactId?: string;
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

type SheetSummary = {
  id: string;
  name: string;
};

type PreviewResponse = {
  mapping?: Record<string, string>;
  unmappedHeaders?: string[];
  preview?: PreviewRow[];
  total?: number;
  duplicateWarnings?: DuplicateEntry[];
  error?: string;
};

type UploadResult = {
  sheet?: SheetSummary;
  sheets?: SheetSummary[];
  batchId?: string;
  created?: number;
  reused?: number;
  total?: number;
  splitSummary?: SplitSummaryItem[];
  skippedDuplicates?: DuplicateEntry[];
  error?: string;
};

const FIELD_LABELS: Record<string, string> = {
  fullName: "Name",
  phone: "Phone",
  email: "Email",
  city: "City",
  source: "Source",
  subSource: "Campaign",
  budgetMin: "Budget min",
  budgetMax: "Budget",
  preferredUnit: "Configuration",
  notes: "Remarks",
  stage: "Stage",
  project: "Project",
};

function todayDateInput() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function CallSheetUpload({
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
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);

  function toggleCaller(id: string) {
    setSelectedCallerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const orderedSelectedCallerIds = callers
    .map((c) => c.id)
    .filter((id) => selectedCallerIds.includes(id));

  const perCallerEstimate =
    preview?.total && orderedSelectedCallerIds.length > 0
      ? Math.round(preview.total / orderedSelectedCallerIds.length)
      : null;

  async function send(previewOnly: boolean) {
    if (!file || !projectId) return;
    setBusy(true);
    setError(null);
    if (!previewOnly) setUploadResult(null);

    const body = new FormData();
    body.append("file", file);
    body.append("projectId", projectId);
    body.append("allottedDate", allottedDate);
    if (distribution === "auto") {
      body.append("assignedToIds", JSON.stringify(orderedSelectedCallerIds));
    } else {
      body.append("assignedToId", assignedToId);
    }
    body.append("name", name);
    if (previewOnly) body.append("preview", "1");

    const res = await fetch("/api/call-sheets/upload", { method: "POST", body });
    const data = (await res.json().catch(() => null)) as
      | (PreviewResponse & UploadResult)
      | null;
    setBusy(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not read this file");
      if (data?.skippedDuplicates?.length) {
        setUploadResult({ skippedDuplicates: data.skippedDuplicates });
      }
      return;
    }
    if (previewOnly) {
      setPreview(data);
      return;
    }

    const hasMultipleSheets = (data?.sheets?.length ?? 0) > 1 || (data?.splitSummary?.length ?? 0) > 0;
    const hasSkipped = (data?.skippedDuplicates?.length ?? 0) > 0;

    if (hasMultipleSheets || hasSkipped) {
      setUploadResult(data);
      router.refresh();
      return;
    }

    if (data?.sheet?.id) {
      router.push(`/call-sheets/${data.sheet.id}`);
      router.refresh();
    }
  }

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Upload call sheet</h2>
          <p className="text-sm text-muted">
            Excel or CSV. Name, mobile, email, city, source, budget, configuration, stage, and remarks are picked up even if the column titles differ.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const link = document.createElement("a");
            link.href = "/api/call-sheets/sample";
            link.download = "propos-call-sheet-sample.xlsx";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }}
        >
          Download sample Excel
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">Sheet name</span>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Morning dial — Skyline"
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
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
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
              {callers.map((caller) => (
                <option key={caller.id} value={caller.id}>
                  {caller.fullName}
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
                    {preview?.total != null
                      ? `${preview.total} leads ÷ ${orderedSelectedCallerIds.length} callers = ~${perCallerEstimate} each`
                      : `${orderedSelectedCallerIds.length} caller${orderedSelectedCallerIds.length === 1 ? "" : "s"} selected · round-robin split`}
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

        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-muted">Excel or CSV</span>
          <Input
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setUploadResult(null);
            }}
          />
        </label>
      </div>

      {preview?.mapping ? (
        <div className="space-y-2 rounded-xl bg-bg p-3 text-[13px]">
          <p className="font-medium text-ink">
            Matched {Object.keys(preview.mapping).length} fields · {preview.total ?? 0} rows
          </p>
          <p className="text-muted">
            {Object.entries(preview.mapping)
              .map(([field, header]) => `${FIELD_LABELS[field] ?? field} ← ${header}`)
              .join(" · ")}
          </p>
          {preview.unmappedHeaders?.length ? (
            <p className="text-muted">
              Extra columns kept in remarks: {preview.unmappedHeaders.join(", ")}
            </p>
          ) : null}
          {preview.duplicateWarnings?.length ? (
            <div className="rounded-lg border border-warning/30 bg-warning-bg p-2.5 text-xs">
              <p className="font-semibold text-warning">
                {preview.duplicateWarnings.length} lead
                {preview.duplicateWarnings.length === 1 ? " is" : "s are"} already active with
                other callers (will be skipped to avoid double-calling):
              </p>
              <ul className="mt-1 space-y-0.5 text-ink">
                {preview.duplicateWarnings.slice(0, 8).map((dup, i) => (
                  <li key={`${dup.phone}-${i}`}>
                    {dup.fullName} ({dup.phone}) — active with {dup.activeWith}
                  </li>
                ))}
                {preview.duplicateWarnings.length > 8 ? (
                  <li className="text-muted">
                    +{preview.duplicateWarnings.length - 8} more duplicate contacts
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
          {preview.preview?.length ? (
            <ul className="grid gap-1 text-ink">
              {preview.preview.map((row, index) => (
                <li key={`${row.phone}-${index}`}>
                  {row.fullName || "Unnamed"} · {row.phone || "No phone"}
                  {row.preferredUnit ? ` · ${row.preferredUnit}` : ""}
                  {row.source ? ` · ${row.source}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {uploadResult ? (
        <div className="space-y-2 rounded-xl border border-border bg-bg p-3 text-[13px]">
          {uploadResult.splitSummary?.length ? (
            <div>
              <p className="font-semibold text-success">
                Auto-shared {uploadResult.total ?? 0} leads across{" "}
                {uploadResult.splitSummary.length} caller
                {uploadResult.splitSummary.length === 1 ? "" : "s"}
              </p>
              <ul className="mt-1.5 space-y-1">
                {uploadResult.splitSummary.map((item) => (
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
          ) : uploadResult.sheets?.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-success">
                Created {uploadResult.sheets[0].name} · {uploadResult.total ?? 0} leads
              </span>
              <Link
                href={`/call-sheets/${uploadResult.sheets[0].id}`}
                className="text-xs font-medium text-accent-ink hover:underline"
              >
                Open call sheet
              </Link>
            </div>
          ) : null}

          {uploadResult.skippedDuplicates?.length ? (
            <div className="rounded-lg border border-warning/30 bg-warning-bg p-2.5 text-xs">
              <p className="font-semibold text-warning">
                Skipped {uploadResult.skippedDuplicates.length} duplicate lead
                {uploadResult.skippedDuplicates.length === 1 ? "" : "s"} already active with other
                callers:
              </p>
              <ul className="mt-1 space-y-0.5 text-ink">
                {uploadResult.skippedDuplicates.slice(0, 10).map((dup, i) => (
                  <li key={`${dup.phone}-${i}`}>
                    {dup.fullName} ({dup.phone}) — active with {dup.activeWith}
                  </li>
                ))}
                {uploadResult.skippedDuplicates.length > 10 ? (
                  <li className="text-muted">
                    +{uploadResult.skippedDuplicates.length - 10} more skipped
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || !file || !projectId}
          onClick={() => void send(true)}
        >
          {busy ? "Reading…" : "Check columns"}
        </Button>
        <Button
          type="button"
          variant="accent"
          disabled={
            busy ||
            !file ||
            !projectId ||
            name.trim().length < 2 ||
            (distribution === "auto" && orderedSelectedCallerIds.length === 0)
          }
          onClick={() => void send(false)}
        >
          {busy ? "Uploading…" : "Create sheet from file"}
        </Button>
      </div>
    </div>
  );
}
