"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ASSET_CATEGORIES } from "@/lib/project-brief-types";

export type AssetRow = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  visibility: string;
  category: string;
  viewCount: number;
  shareCount: number;
  url: string;
  createdAt: string;
};

export type ProjectBriefFormValues = {
  reraNumber: string;
  possessionDate: string;
  paymentPlan: string;
  amenities: string;
  highlights: string;
};

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function categoryLabel(value: string): string {
  return ASSET_CATEGORIES.find((c) => c.value === value)?.label ?? "Other";
}

export function AssetsClient({
  projectId,
  initialAssets,
  initialBrief,
}: {
  projectId: string;
  initialAssets: AssetRow[];
  initialBrief: ProjectBriefFormValues;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [assets, setAssets] = useState(initialAssets);
  const [visibility, setVisibility] = useState("INTERNAL");
  const [category, setCategory] = useState<string>(ASSET_CATEGORIES[0].value);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState<string>(ASSET_CATEGORIES[0].value);
  const [editVisibility, setEditVisibility] = useState("INTERNAL");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [reraNumber, setReraNumber] = useState(initialBrief.reraNumber);
  const [possessionDate, setPossessionDate] = useState(initialBrief.possessionDate);
  const [paymentPlan, setPaymentPlan] = useState(initialBrief.paymentPlan);
  const [amenities, setAmenities] = useState(initialBrief.amenities);
  const [highlights, setHighlights] = useState(initialBrief.highlights);
  const [savingBrief, setSavingBrief] = useState(false);
  const [briefSaved, setBriefSaved] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  async function onUpload(file: File | null, input?: HTMLInputElement | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("projectId", projectId);
      form.set("visibility", visibility);
      form.set("category", category);
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        asset?: AssetRow;
      } | null;
      if (!res.ok || !data?.asset) {
        setError(data?.error ?? "Upload failed");
        return;
      }
      setAssets((prev) => [data.asset!, ...prev]);
      router.refresh();
    } catch {
      setError("Network error while uploading file");
    } finally {
      setBusy(false);
      if (input) input.value = "";
    }
  }

  function startEdit(asset: AssetRow) {
    setEditingId(asset.id);
    setEditName(asset.name);
    setEditCategory(asset.category);
    setEditVisibility(asset.visibility);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  async function onSaveEdit(asset: AssetRow) {
    if (!editName.trim()) {
      setEditError("Asset name is required.");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          category: editCategory,
          visibility: editVisibility,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        asset?: Partial<AssetRow>;
      } | null;
      if (!res.ok || !data?.asset) {
        setEditError(data?.error ?? "Update failed");
        return;
      }
      setAssets((prev) =>
        prev.map((item) => (item.id === asset.id ? { ...item, ...data.asset } : item)),
      );
      setEditingId(null);
      router.refresh();
    } catch {
      setEditError("Network error while updating asset");
    } finally {
      setSavingEdit(false);
    }
  }

  async function onDelete(id: string) {
    const asset = assets.find((a) => a.id === id);
    const ok = await confirm({
      title: "Delete this file?",
      description: asset
        ? `"${asset.name}" will be permanently removed and shared links may stop working.`
        : "This file will be permanently removed.",
      confirmLabel: "Delete file",
      variant: "danger",
    });
    if (!ok) return;
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/assets/${id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Delete failed");
        return;
      }
      setAssets((prev) => prev.filter((a) => a.id !== id));
      router.refresh();
    } catch {
      setError("Network error while deleting asset");
    } finally {
      setDeletingId(null);
    }
  }

  async function onSaveBrief(e: React.FormEvent) {
    e.preventDefault();
    setSavingBrief(true);
    setBriefSaved(false);
    setBriefError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reraNumber: reraNumber.trim() || null,
          possessionDate: possessionDate.trim() || null,
          paymentPlan: paymentPlan.trim() || null,
          amenities: amenities.trim() || null,
          highlights: highlights.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setBriefError(data?.error ?? "Failed to save project brief");
        return;
      }
      setBriefSaved(true);
      router.refresh();
    } catch {
      setBriefError("Network error while saving project brief");
    } finally {
      setSavingBrief(false);
    }
  }

  return (
    <>
      <PageSection title="Upload">
        <ListPanel className="space-y-3 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <label className="block min-w-[150px] text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Category</span>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {ASSET_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block min-w-[150px] text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Visibility</span>
              <Select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="INTERNAL">Internal</option>
                <option value="CP">Channel partners</option>
                <option value="PUBLIC">Public</option>
              </Select>
            </label>
            <label className="block min-w-0 flex-1 text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">File (max 25MB)</span>
              <input
                type="file"
                disabled={busy}
                className="block w-full text-sm text-muted file:mr-3 file:rounded-[10px] file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                onChange={(e) => void onUpload(e.target.files?.[0] ?? null, e.target)}
              />
            </label>
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </ListPanel>
      </PageSection>

      <PageSection title="Vault">
        {assets.length === 0 ? (
          <EmptyState
            title="No files yet"
            description="Upload brochures, floor plates, and RERA packs. Local disk works without S3."
          />
        ) : (
          <ListPanel>
            {assets.map((asset, i) => (
              <div
                key={asset.id}
                className={`px-4 py-3.5 ${i > 0 ? "border-t border-border" : ""}`}
              >
                {editingId === asset.id ? (
                  <div className="space-y-3">
                    <div className="grid gap-3 md:grid-cols-4">
                      <label className="block text-sm md:col-span-2">
                        <span className="mb-1 block text-xs font-medium text-muted">Name</span>
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          required
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-medium text-muted">Category</span>
                        <Select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                        >
                          {ASSET_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                              {cat.label}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-medium text-muted">Visibility</span>
                        <Select
                          value={editVisibility}
                          onChange={(e) => setEditVisibility(e.target.value)}
                        >
                          <option value="INTERNAL">Internal</option>
                          <option value="CP">Channel partners</option>
                          <option value="PUBLIC">Public</option>
                        </Select>
                      </label>
                    </div>
                    {editError ? <p className="text-sm text-danger">{editError}</p> : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="accent"
                        size="sm"
                        disabled={savingEdit}
                        onClick={() => void onSaveEdit(asset)}
                      >
                        {savingEdit ? "Saving…" : "Save"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingEdit}
                        onClick={cancelEdit}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-ink">{asset.name}</p>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {formatBytes(asset.sizeBytes)} · {asset.mimeType || "file"} ·{" "}
                        {asset.viewCount ?? 0} views · {asset.shareCount ?? 0} shares
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{categoryLabel(asset.category)}</Badge>
                      <Badge tone={asset.visibility === "INTERNAL" ? "warning" : "success"}>
                        {asset.visibility}
                      </Badge>
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Open
                      </a>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => startEdit(asset)}
                        aria-label={`Edit ${asset.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={deletingId === asset.id}
                        onClick={() => void onDelete(asset.id)}
                        aria-label={`Delete ${asset.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger" />
                        {deletingId === asset.id ? "Deleting…" : "Delete"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </ListPanel>
        )}
      </PageSection>

      <PageSection title="Project Talking Points & Brief">
        <ListPanel className="p-4 sm:p-5">
          <form onSubmit={(e) => void onSaveBrief(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block text-[13px] text-muted">RERA number</span>
                <Input
                  value={reraNumber}
                  onChange={(e) => {
                    setReraNumber(e.target.value);
                    setBriefSaved(false);
                  }}
                  placeholder="e.g. PRM/KA/RERA/1251/446/PR/..."
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-[13px] text-muted">Possession date</span>
                <Input
                  value={possessionDate}
                  onChange={(e) => {
                    setPossessionDate(e.target.value);
                    setBriefSaved(false);
                  }}
                  placeholder="e.g. Dec 2027 / Ready to move"
                />
              </label>
            </div>

            <label className="block text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Payment plan</span>
              <Input
                value={paymentPlan}
                onChange={(e) => {
                  setPaymentPlan(e.target.value);
                  setBriefSaved(false);
                }}
                placeholder="e.g. 20:80 CLP, 10% booking, no pre-EMI till possession"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Amenities</span>
              <textarea
                rows={3}
                value={amenities}
                onChange={(e) => {
                  setAmenities(e.target.value);
                  setBriefSaved(false);
                }}
                placeholder="Clubhouse, infinity pool, EV charging, coworking lounge…"
                className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block text-[13px] text-muted">Key highlights</span>
              <textarea
                rows={3}
                value={highlights}
                onChange={(e) => {
                  setHighlights(e.target.value);
                  setBriefSaved(false);
                }}
                placeholder="5 min from metro, 80% open green space, corner plot…"
                className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="accent" disabled={savingBrief}>
                {savingBrief ? "Saving…" : "Save talking points"}
              </Button>
              {briefSaved ? <span className="text-xs text-success">Saved!</span> : null}
              {briefError ? <span className="text-xs text-danger">{briefError}</span> : null}
            </div>
          </form>
        </ListPanel>
      </PageSection>
    </>
  );
}
