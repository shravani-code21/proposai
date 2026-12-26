"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type TowerDraft = {
  name: string;
  floors: string;
  unitsPerFloor: string;
};

export function CreateProjectForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [projectType, setProjectType] = useState("RESIDENTIAL");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [address, setAddress] = useState("");
  const [towers, setTowers] = useState<TowerDraft[]>([
    { name: "Tower A", floors: "12", unitsPerFloor: "4" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateTower(index: number, patch: Partial<TowerDraft>) {
    setTowers((prev) => prev.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        projectType,
        city,
        state,
        address,
        towers: towers
          .filter((t) => t.name.trim())
          .map((t) => ({
            name: t.name.trim(),
            floors: Number(t.floors) || 1,
            unitsPerFloor: Number(t.unitsPerFloor) || 4,
          })),
      }),
    });
    const data = (await res.json().catch(() => null)) as
      | { project?: { id: string }; error?: string }
      | null;
    if (!res.ok || !data?.project) {
      setBusy(false);
      setError(data?.error ?? "Could not create project");
      return;
    }

    await fetch("/api/project/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.project.id }),
    }).catch(() => null);

    setBusy(false);
    router.push(`/projects/${data.project.id}`);
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <div>
        <h2 className="text-base font-semibold text-ink">Add project</h2>
        <p className="mt-1 text-sm text-muted">
          Create the development, seed towers &amp; units, then attach call sheets and pricing.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1.5 block text-[13px] text-muted">Project name *</span>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Green Valley Residences"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-[13px] text-muted">Type</span>
          <Select value={projectType} onChange={(e) => setProjectType(e.target.value)}>
            <option value="RESIDENTIAL">Residential</option>
            <option value="COMMERCIAL">Commercial</option>
            <option value="PLOTTED">Plotted</option>
            <option value="VILLA">Villa</option>
          </Select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-[13px] text-muted">City</span>
          <Input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Pune"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-[13px] text-muted">State</span>
          <Input
            value={state}
            onChange={(e) => setState(e.target.value)}
            placeholder="Maharashtra"
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1.5 block text-[13px] text-muted">Site address</span>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Survey No., area, landmark"
          />
        </label>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">Towers &amp; starter inventory</h3>
            <p className="text-xs text-muted">
              Optional — generates available units so stacking plan isn’t empty.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setTowers((prev) => [
                ...prev,
                {
                  name: `Tower ${String.fromCharCode(65 + prev.length)}`,
                  floors: "10",
                  unitsPerFloor: "4",
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add tower
          </Button>
        </div>

        <div className="space-y-2">
          {towers.map((tower, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-xl border border-border bg-bg/60 p-3 sm:grid-cols-[1.4fr_0.7fr_0.7fr_auto]"
            >
              <label className="block text-sm">
                <span className="mb-1.5 block text-[13px] text-muted">Tower name</span>
                <Input
                  value={tower.name}
                  onChange={(e) => updateTower(index, { name: e.target.value })}
                  required
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-[13px] text-muted">Floors</span>
                <Input
                  type="number"
                  min={1}
                  max={40}
                  value={tower.floors}
                  onChange={(e) => updateTower(index, { floors: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-[13px] text-muted">Units / floor</span>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={tower.unitsPerFloor}
                  onChange={(e) => updateTower(index, { unitsPerFloor: e.target.value })}
                />
              </label>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={towers.length === 1}
                  onClick={() => setTowers((prev) => prev.filter((_, i) => i !== index))}
                  aria-label="Remove tower"
                >
                  <Trash2 className="h-4 w-4 text-muted" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="accent" disabled={busy || !name.trim()}>
          {busy ? "Creating…" : "Create project"}
        </Button>
        <p className="text-xs text-muted">
          Next: pricing → import leads → call sheet → assign telecaller
        </p>
      </div>
    </form>
  );
}
