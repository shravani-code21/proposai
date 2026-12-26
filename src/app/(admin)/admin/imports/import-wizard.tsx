"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const STEPS = ["Upload Excel", "Confirm project", "Import"];

export function ImportWizard({
  projects,
}: {
  projects: { id: string; name: string }[];
}) {
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    created: number;
    skipped: number;
    errors: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runImport() {
    if (!file || !projectId) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.append("file", file);
    body.append("projectId", projectId);
    const res = await fetch("/api/imports/leads", { method: "POST", body });
    setBusy(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Import failed");
      return;
    }
    const data = (await res.json()) as {
      created: number;
      skipped: number;
      errors: string[];
    };
    setResult(data);
    setStep(2);
  }

  return (
    <div className="space-y-5">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className={`rounded-full px-3 py-1 text-[13px] font-medium ${
              i === step
                ? "bg-accent-soft text-accent"
                : i < step
                  ? "bg-success-bg text-success"
                  : "bg-bg text-muted"
            }`}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Upload Excel or CSV. Similar column titles such as Customer Name, Mobile Number, Lead Source, Budget, and Configuration are matched automatically.
          </p>
          <a
            href="/api/imports/leads/sample"
            className="inline-flex h-8 items-center rounded-[10px] border border-border bg-surface px-3 text-xs font-semibold text-ink hover:bg-bg"
          >
            Download sample Excel
          </a>
          <Input
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            variant="accent"
            disabled={!file}
            onClick={() => setStep(1)}
          >
            Continue
          </Button>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            File: <span className="font-medium text-ink">{file?.name}</span>
          </p>
          <label className="block text-sm">
            <span className="mb-1.5 block text-[13px] text-muted">Target project</span>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>
          {error ? (
            <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
          ) : null}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={busy || !projectId}
              onClick={() => void runImport()}
            >
              {busy ? "Importing…" : "Start import"}
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 && result ? (
        <div className="space-y-2 text-sm">
          <p className="text-success">
            Created {result.created} leads · skipped {result.skipped}
          </p>
          {result.errors.length > 0 ? (
            <ul className="list-disc pl-5 text-muted">
              {result.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
          <Button type="button" variant="outline" onClick={() => {
            setStep(0);
            setFile(null);
            setResult(null);
          }}>
            Import another file
          </Button>
        </div>
      ) : null}
    </div>
  );
}
