"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  FileText,
  HelpCircle,
  Lock,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileSheet } from "@/components/patterns/mobile-sheet";
import { MobileActionBar } from "@/components/patterns/mobile-action-bar";
import { MobileSectionTabs } from "@/components/patterns/mobile-section-tabs";
import { ASSET_CATEGORIES, type ProjectBriefData } from "@/lib/project-brief-types";
import { cn } from "@/lib/utils";

function formatPrice(amount: number | null): string {
  if (!amount) return "—";
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  return `₹${Math.round(amount / 100000)} L`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function categoryLabel(value: string): string {
  return ASSET_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export function ProjectBriefDrawer({
  open,
  onClose,
  project,
  lead,
  simpleMode = false,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectBriefData;
  lead: { id: string; contactName: string; phone: string } | null;
  simpleMode?: boolean;
}) {
  const [tab, setTab] = useState<"brief" | "whatsapp">("brief");
  const [query, setQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState<"all" | "configs" | "faqs" | "pdfs">("all");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>(() =>
    project.assets
      .filter((a) => a.visibility !== "INTERNAL")
      .slice(0, 1)
      .map((a) => a.id),
  );
  const [customNote, setCustomNote] = useState("");
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedFaqId, setCopiedFaqId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const talkingPoints = useMemo(
    () =>
      [
        { label: "RERA", value: project.reraNumber },
        { label: "Possession", value: project.possessionDate },
        { label: "Payment plan", value: project.paymentPlan },
        { label: "Amenities", value: project.amenities },
        { label: "Highlights", value: project.highlights },
      ].filter((item): item is { label: string; value: string } => Boolean(item.value?.trim())),
    [project],
  );

  const filteredTalkingPoints = useMemo(() => {
    if (!q) return talkingPoints;
    return talkingPoints.filter(
      (tp) => tp.label.toLowerCase().includes(q) || tp.value.toLowerCase().includes(q),
    );
  }, [talkingPoints, q]);

  const filteredConfigs = useMemo(() => {
    if (!q) return project.configs;
    return project.configs.filter(
      (c) =>
        c.unitType.toLowerCase().includes(q) ||
        c.facings.some((f) => f.toLowerCase().includes(q)) ||
        formatPrice(c.minPrice).toLowerCase().includes(q),
    );
  }, [project.configs, q]);

  const filteredTowers = useMemo(() => {
    if (!q) return project.towers;
    return project.towers.filter((t) => t.name.toLowerCase().includes(q));
  }, [project.towers, q]);

  const filteredAssets = useMemo(() => {
    if (!q) return project.assets;
    return project.assets.filter((a) => {
      const catLabel = categoryLabel(a.category).toLowerCase();
      return (
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        a.mimeType.toLowerCase().includes(q) ||
        (a.mimeType.includes("pdf") && "pdf brochure".includes(q))
      );
    });
  }, [project.assets, q]);

  const shareableAssets = useMemo(
    () => project.assets.filter((a) => a.visibility !== "INTERNAL"),
    [project.assets],
  );

  const filteredShareableAssets = useMemo(
    () => filteredAssets.filter((a) => a.visibility !== "INTERNAL"),
    [filteredAssets],
  );

  const internalAssets = useMemo(
    () => filteredAssets.filter((a) => a.visibility === "INTERNAL"),
    [filteredAssets],
  );

  const filteredFaqs = useMemo(() => {
    const list = project.faqs ?? [];
    if (!q) return list;
    return list.filter(
      (f) =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q),
    );
  }, [project.faqs, q]);

  if (!open) return null;

  function toggleAsset(id: string) {
    setSelectedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function buildLocalMessage(): string {
    const lines: string[] = [];
    if (customNote.trim()) {
      lines.push(customNote.trim());
    } else if (lead) {
      lines.push(`Hi ${lead.contactName}, sharing details for ${project.name} as discussed.`);
    }
    if (includeSummary) {
      lines.push(`*${project.name}* (${project.projectType.toLowerCase()})`);
      if (project.location) lines.push(`Location: ${project.location}`);
      if (project.reraNumber) lines.push(`RERA: ${project.reraNumber}`);
      if (project.possessionDate) lines.push(`Possession: ${project.possessionDate}`);
      if (project.configs.length) {
        lines.push(`Configurations: ${project.configs.map((c) => c.unitType).join(", ")}`);
      }
      if (project.minPrice) {
        lines.push(
          project.minPrice === project.maxPrice
            ? `Starting from: ${formatPrice(project.minPrice)}`
            : `Price range: ${formatPrice(project.minPrice)} – ${formatPrice(project.maxPrice)}`,
        );
      }
    }
    const chosen = shareableAssets.filter((a) => selectedAssetIds.includes(a.id));
    if (chosen.length) {
      lines.push("", "*Brochures & Documents:*");
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      for (const a of chosen) {
        lines.push(`• ${a.name}: ${origin}${a.url}`);
      }
    }
    return lines.join("\n").trim();
  }

  async function handleCopy() {
    const text = buildLocalMessage();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg("Could not copy to clipboard.");
    }
  }

  async function handleCopyFaq(id: string, answer: string) {
    try {
      await navigator.clipboard.writeText(answer);
      setCopiedFaqId(id);
      setTimeout(() => setCopiedFaqId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      /* ignore */
    }
  }

  async function handleSendWhatsApp() {
    if (!lead) return;
    setSending(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const note =
        customNote.trim() ||
        `Hi ${lead.contactName}, sharing details for ${project.name} as discussed.`;
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toPhone: lead.phone,
          mode: "project_share",
          projectId: project.id,
          projectLeadId: lead.id,
          assetIds: selectedAssetIds,
          includeProjectSummary: includeSummary,
          customNote: note,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        mode?: string;
        waUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        if (data.waUrl) {
          window.open(data.waUrl, "_blank", "noopener,noreferrer");
          setStatusMsg("Opened WhatsApp Web with selected project details.");
          return;
        }
        setErrorMsg(data.error ?? "Could not send WhatsApp message.");
        return;
      }
      if (data.mode === "wa_me" && data.waUrl) {
        window.open(data.waUrl, "_blank", "noopener,noreferrer");
        setStatusMsg("Opened WhatsApp with project details & selected PDFs.");
      } else if (data.mode === "qr") {
        setStatusMsg("Sent from your linked QR WhatsApp number! Saved in /whatsapp inbox.");
      } else {
        setStatusMsg("Sent on WhatsApp!");
      }
    } catch {
      setErrorMsg("Network error while preparing WhatsApp message.");
    } finally {
      setSending(false);
    }
  }

  const previewMessage = buildLocalMessage();
  const canSend =
    Boolean(lead) &&
    (includeSummary || selectedAssetIds.length > 0 || customNote.trim().length > 0);

  const headerSlot = (
    <>
      <div className="flex items-center gap-2 border-b border-border bg-bg/40 px-4 py-2 sm:px-5 sm:py-2.5">
        <button
          type="button"
          onClick={() => setTab("brief")}
          className={cn(
            "inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-[12.5px] font-semibold transition-colors sm:min-h-[36px] sm:rounded-lg sm:text-xs",
            tab === "brief"
              ? "bg-accent text-white shadow-sm"
              : "text-muted hover:bg-surface hover:text-ink",
          )}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Brief &amp; FAQs</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("whatsapp")}
          className={cn(
            "inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-[12.5px] font-semibold transition-colors sm:min-h-[36px] sm:rounded-lg sm:text-xs",
            tab === "whatsapp"
              ? "bg-accent text-white shadow-sm"
              : "text-muted hover:bg-surface hover:text-ink",
          )}
        >
          <MessageCircle
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              tab === "whatsapp" ? "text-white" : "text-success",
            )}
          />
          <span className="truncate">Send on WhatsApp</span>
          {selectedAssetIds.length > 0 ? (
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                tab === "whatsapp"
                  ? "bg-white/20 text-white"
                  : "bg-accent-soft text-accent-ink",
              )}
            >
              {selectedAssetIds.length}
            </span>
          ) : null}
        </button>
      </div>

      {tab === "brief" ? (
        <div className="space-y-2 border-b border-border px-4 py-2.5 sm:px-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search FAQs, RERA, 2 BHK, brochure…"
              className="h-10 pl-9 sm:h-9"
            />
          </div>
          <MobileSectionTabs
            value={sectionFilter}
            onChange={setSectionFilter}
            items={[
              { id: "all", label: "All" },
              { id: "configs", label: "Pricing", count: project.configs.length },
              { id: "faqs", label: "FAQs", count: project.faqs?.length ?? 0 },
              {
                id: "pdfs",
                label: "PDFs",
                count: (simpleMode ? shareableAssets : project.assets).length,
              },
            ]}
          />
        </div>
      ) : null}
    </>
  );

  const footer =
    tab === "brief" ? (
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-xs text-muted">
          {lead ? (
            <span className="block truncate">
              Share with <strong className="text-ink">{lead.contactName}</strong>
            </span>
          ) : (
            <span>Select a lead to share</span>
          )}
        </div>
        <Button
          type="button"
          variant="accent"
          size="md"
          onClick={() => setTab("whatsapp")}
          className="shrink-0 sm:h-9 sm:px-3.5 sm:text-xs"
        >
          <MessageCircle className="h-4 w-4" />
          Send on WhatsApp
        </Button>
      </div>
    ) : (
      <MobileActionBar error={errorMsg} status={statusMsg}>
        <Button
          type="button"
          variant="accent"
          size="md"
          disabled={sending || !canSend}
          onClick={() => void handleSendWhatsApp()}
          className="min-w-0 flex-1"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {sending
              ? "Sending…"
              : lead
                ? `Send to ${lead.contactName}`
                : "Select a lead"}
          </span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => void handleCopy()}
          className="shrink-0"
        >
          {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </Button>
      </MobileActionBar>
    );

  return (
    <MobileSheet
      open={open}
      onClose={onClose}
      title={project.name}
      subtitle={
        project.location ? (
          <span className="flex items-center gap-1 truncate">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{project.location}</span>
          </span>
        ) : undefined
      }
      icon={<Building2 className="h-4 w-4 text-accent" />}
      headerSlot={headerSlot}
      footer={footer}
    >
      {tab === "brief" ? (
        <div className="space-y-5">
              {/* Key Numbers */}
              {sectionFilter === "all" ? (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="min-w-0 rounded-xl border border-border bg-bg/60 p-3">
                    <p className="text-[11px] font-medium text-muted">Price range</p>
                    <p className="mt-1 break-words text-sm font-semibold text-ink">
                      {project.minPrice
                        ? `${formatPrice(project.minPrice)}${project.maxPrice && project.maxPrice !== project.minPrice ? ` – ${formatPrice(project.maxPrice)}` : ""}`
                        : "On request"}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border bg-bg/60 p-3">
                    <p className="text-[11px] font-medium text-muted">Inventory</p>
                    <p className="mt-1 break-words text-sm font-semibold text-ink">
                      {project.availableUnits} / {project.totalUnits} avail
                    </p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border bg-bg/60 p-3">
                    <p className="text-[11px] font-medium text-muted">Towers</p>
                    <p className="mt-1 text-sm font-semibold text-ink">{project.towers.length}</p>
                  </div>
                </div>
              ) : null}

              {/* Talking Points */}
              {sectionFilter === "all" && talkingPoints.length > 0 ? (
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    Talking Points
                  </h3>
                  {filteredTalkingPoints.length === 0 ? (
                    <p className="text-xs text-muted">No matching talking points.</p>
                  ) : (
                    <dl className="space-y-2 rounded-xl border border-border bg-bg/40 p-3.5 text-sm">
                      {filteredTalkingPoints.map((tp) => (
                        <div key={tp.label} className="grid grid-cols-[92px_minmax(0,1fr)] gap-2">
                          <dt className="text-xs font-medium text-muted">{tp.label}</dt>
                          <dd className="min-w-0 whitespace-pre-line break-words text-xs text-ink">
                            {tp.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              ) : null}

              {/* Configurations & Pricing */}
              {sectionFilter === "all" || sectionFilter === "configs" ? (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Configurations & Pricing
                  </h3>
                  {filteredConfigs.length === 0 ? (
                    <p className="text-xs text-muted">
                      {q ? "No matching configurations." : "No unit configurations added yet."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {filteredConfigs.map((cfg) => (
                        <div
                          key={cfg.unitType}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg/40 px-3.5 py-2.5 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-ink">{cfg.unitType}</p>
                            <p className="truncate text-xs text-muted">
                              {cfg.minArea
                                ? `${cfg.minArea}${cfg.maxArea && cfg.maxArea !== cfg.minArea ? `–${cfg.maxArea}` : ""} sq.ft`
                                : "Area N/A"}
                              {cfg.facings.length ? ` · ${cfg.facings.slice(0, 3).join(", ")}` : ""}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-semibold text-ink">
                              {formatPrice(cfg.minPrice)}
                              {cfg.maxPrice && cfg.maxPrice !== cfg.minPrice
                                ? ` – ${formatPrice(cfg.maxPrice)}`
                                : ""}
                            </p>
                            <p className="text-xs text-success">{cfg.available} available</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {sectionFilter === "configs" && filteredTowers.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {filteredTowers.map((t) => (
                        <span
                          key={t.id}
                          className="rounded-lg border border-border bg-bg/50 px-2.5 py-1 text-xs font-medium text-ink"
                        >
                          {t.name}
                          {t.floors ? ` · ${t.floors}F` : ""} ({t.unitCount} units)
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* FAQs */}
              {sectionFilter === "all" || sectionFilter === "faqs" ? (
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <HelpCircle className="h-3.5 w-3.5 text-accent" />
                    Project FAQs ({filteredFaqs.length})
                  </h3>
                  {filteredFaqs.length === 0 ? (
                    <p className="text-xs text-muted">
                      {q ? "No matching FAQs." : "No FAQs added for this project yet."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {filteredFaqs.map((faq) => (
                        <div
                          key={faq.id}
                          className="rounded-xl border border-border bg-bg/40 p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-ink">{faq.question}</p>
                            <button
                              type="button"
                              onClick={() => void handleCopyFaq(faq.id, faq.answer)}
                              className="inline-flex shrink-0 items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted hover:text-ink"
                            >
                              {copiedFaqId === faq.id ? (
                                <Check className="h-3 w-3 text-success" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedFaqId === faq.id ? "Copied" : "Copy"}
                            </button>
                          </div>
                          <p className="mt-1 whitespace-pre-line text-muted">{faq.answer}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* PDFs & Brochures */}
              {sectionFilter === "all" || sectionFilter === "pdfs" ? (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Brochures & PDFs ({(simpleMode ? filteredShareableAssets : filteredAssets).length})
                  </h3>
                  {(simpleMode ? filteredShareableAssets : filteredAssets).length === 0 ? (
                    <p className="text-xs text-muted">
                      {q ? "No matching documents." : "No brochures or PDFs uploaded yet."}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {(simpleMode ? filteredShareableAssets : filteredAssets).map((asset) => (
                        <li
                          key={asset.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg/40 px-3 py-2.5 text-sm"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            {asset.visibility === "INTERNAL" ? (
                              <Lock className="h-4 w-4 shrink-0 text-muted" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0 text-accent" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-ink">{asset.name}</p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                <Badge tone="neutral">{categoryLabel(asset.category)}</Badge>
                                <span className="text-[11px] text-muted">
                                  {formatBytes(asset.sizeBytes)}
                                  {asset.visibility === "INTERNAL" ? " · Internal only" : ""}
                                </span>
                              </div>
                            </div>
                          </div>
                          <a
                            href={asset.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-bg"
                          >
                            View
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
        </div>
      ) : (
        /* Dedicated 1-2-3 WhatsApp Composer Tab */
        <div className="space-y-4 sm:space-y-5">
              {/* Step 1: Recipient */}
              <div className="rounded-xl border border-border bg-bg/50 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  1. Recipient
                </p>
                {lead ? (
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-semibold text-ink">{lead.contactName}</p>
                    <Badge tone="neutral" className="shrink-0">{lead.phone}</Badge>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-muted">
                    No lead selected. Select a lead in the queue first.
                  </p>
                )}
              </div>

              {/* Step 2: What to include */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  2. Choose what to send
                </p>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-3 hover:border-border-strong">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => setIncludeSummary(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-[var(--accent)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">Project summary & pricing</p>
                    <p className="text-xs text-muted">
                      Location, RERA, possession, unit configs, and price range.
                    </p>
                  </div>
                </label>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-ink">
                      Brochures & PDFs ({shareableAssets.length} shareable)
                    </p>
                    {internalAssets.length > 0 ? (
                      <span className="text-[11px] text-muted">
                        {internalAssets.length} internal hidden
                      </span>
                    ) : null}
                  </div>
                  {shareableAssets.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted">
                      No Public/CP brochures uploaded yet. Managers can upload them in Project →
                      Assets.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {shareableAssets.map((asset) => {
                        const selected = selectedAssetIds.includes(asset.id);
                        return (
                          <li
                            key={asset.id}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                              selected
                                ? "border-accent/50 bg-accent-soft/40"
                                : "border-border bg-surface",
                            )}
                          >
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleAsset(asset.id)}
                                className="h-4 w-4 shrink-0 rounded border-border accent-[var(--accent)]"
                              />
                              <FileText className="h-4 w-4 shrink-0 text-accent" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-ink">
                                  {asset.name}
                                </span>
                                <span className="block text-[11px] text-muted">
                                  {categoryLabel(asset.category)} · {formatBytes(asset.sizeBytes)}
                                </span>
                              </span>
                            </label>
                            <a
                              href={asset.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-bg px-2.5 text-xs font-medium text-ink hover:bg-surface"
                            >
                              View
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {/* Step 3: Personal note & Live Preview */}
              {!simpleMode ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    3. Personal note & message preview
                  </p>
                  <Input
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder={
                      lead
                        ? `Hi ${lead.contactName}, sharing details for ${project.name} as discussed.`
                        : "Optional intro note…"
                    }
                  />
                  <div className="rounded-xl border border-border bg-bg/60 p-3">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Message preview
                    </p>
                    <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-ink">
                      {previewMessage || "Select summary or a brochure above to preview message."}
                    </pre>
                  </div>
                </div>
              ) : null}
        </div>
      )}
    </MobileSheet>
  );
}
