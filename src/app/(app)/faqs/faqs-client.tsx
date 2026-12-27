"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { ListPanel, PageSection } from "@/components/patterns/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FAQ_CATEGORIES } from "@/lib/project-brief-types";
import { cn } from "@/lib/utils";

export type FaqRow = {
  id: string;
  projectId: string;
  projectName: string;
  question: string;
  answer: string;
  category: string;
};

function categoryLabel(value: string) {
  return FAQ_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export function FaqsClient({
  projects,
  initialProjectId,
  canManage,
  initialFaqs,
}: {
  projects: { id: string; name: string }[];
  initialProjectId: string;
  canManage: boolean;
  initialFaqs: FaqRow[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [faqs, setFaqs] = useState(initialFaqs);
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [newProjectId, setNewProjectId] = useState(
    initialProjectId || projects[0]?.id || "",
  );
  const [newCategory, setNewCategory] = useState<string>("GENERAL");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState("");
  const [editAnswer, setEditAnswer] = useState("");
  const [editCategory, setEditCategory] = useState("GENERAL");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faqs.filter((f) => {
      if (projectFilter && f.projectId !== projectFilter) return false;
      if (categoryFilter !== "ALL" && f.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.projectName.toLowerCase().includes(q) ||
        categoryLabel(f.category).toLowerCase().includes(q)
      );
    });
  }, [faqs, projectFilter, categoryFilter, query]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newProjectId || question.trim().length < 3 || answer.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${newProjectId}/faqs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          answer: answer.trim(),
          category: newCategory,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        faq?: { id: string; projectId: string; question: string; answer: string; category: string };
      } | null;
      if (!res.ok || !data?.faq) {
        setError(data?.error ?? "Could not add FAQ");
        return;
      }
      const projectName =
        projects.find((p) => p.id === data.faq!.projectId)?.name ?? "Project";
      setFaqs((prev) => [{ ...data.faq!, projectName }, ...prev]);
      setQuestion("");
      setAnswer("");
      router.refresh();
    } catch {
      setError("Network error while adding FAQ");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(faq: FaqRow) {
    const ok = await confirm({
      title: "Delete this FAQ?",
      description: `"${faq.question}" will be permanently removed from ${faq.projectName}.`,
      confirmLabel: "Delete FAQ",
      variant: "danger",
    });
    if (!ok) return;
    setDeletingId(faq.id);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${faq.projectId}/faqs/${faq.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFaqs((prev) => prev.filter((item) => item.id !== faq.id));
        router.refresh();
      } else {
        setError("Could not delete FAQ");
      }
    } catch {
      setError("Network error while deleting FAQ");
    } finally {
      setDeletingId(null);
    }
  }

  function startEdit(faq: FaqRow) {
    setEditingId(faq.id);
    setEditQuestion(faq.question);
    setEditAnswer(faq.answer);
    setEditCategory(faq.category);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  async function onSaveEdit(faq: FaqRow) {
    if (editQuestion.trim().length < 3 || editAnswer.trim().length < 3) {
      setEditError("Question and answer must each be at least 3 characters.");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/projects/${faq.projectId}/faqs/${faq.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: editQuestion.trim(),
          answer: editAnswer.trim(),
          category: editCategory,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        faq?: { id: string; question: string; answer: string; category: string };
      } | null;
      if (!res.ok || !data?.faq) {
        setEditError(data?.error ?? "Could not update FAQ");
        return;
      }
      setFaqs((prev) =>
        prev.map((item) =>
          item.id === faq.id
            ? {
                ...item,
                question: data.faq!.question,
                answer: data.faq!.answer,
                category: data.faq!.category,
              }
            : item,
        ),
      );
      setEditingId(null);
      router.refresh();
    } catch {
      setEditError("Network error while updating FAQ");
    } finally {
      setSavingEdit(false);
    }
  }

  async function copyAnswer(faq: FaqRow) {
    try {
      await navigator.clipboard.writeText(faq.answer);
      setCopiedId(faq.id);
      setTimeout(() => setCopiedId((prev) => (prev === faq.id ? null : prev)), 2000);
    } catch {
      setError("Could not copy answer to clipboard");
    }
  }

  return (
    <div className="space-y-6">
      {canManage && projects.length > 0 ? (
        <PageSection title="Add project FAQ">
          <form onSubmit={onCreate} className="panel space-y-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-medium text-muted">Project</span>
                <Select
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                  required
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-medium text-muted">Category</span>
                <Select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                >
                  {FAQ_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-muted">Question</span>
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g., What is the booking amount and cancellation policy?"
                  required
                  minLength={3}
                />
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-muted">Answer</span>
                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  rows={3}
                  required
                  minLength={3}
                  placeholder="Clear, accurate answer for callers to read or send on WhatsApp…"
                  className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)]"
                />
              </label>
            </div>
            {error ? <p className="text-sm text-danger">{error}</p> : null}
            <Button type="submit" variant="accent" disabled={busy}>
              <Plus className="h-4 w-4" />
              {busy ? "Adding…" : "Add FAQ"}
            </Button>
          </form>
        </PageSection>
      ) : null}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search FAQs by keyword (RERA, parking, loan, possession, price)…"
              className="h-9 pl-8 text-[13px]"
            />
          </div>
          <Select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="w-full sm:w-auto sm:min-w-[180px]"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("ALL")}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
              categoryFilter === "ALL"
                ? "border-accent bg-accent-soft text-accent-ink"
                : "border-border bg-surface text-muted hover:text-ink",
            )}
          >
            All
          </button>
          {FAQ_CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategoryFilter(c.value)}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                categoryFilter === c.value
                  ? "border-accent bg-accent-soft text-accent-ink"
                  : "border-border bg-surface text-muted hover:text-ink",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No FAQs found"
          description={
            canManage
              ? "Add your first project FAQ above so telecallers can answer buyer questions fast."
              : "Ask your manager or director to add FAQs for this project."
          }
        />
      ) : (
        <ListPanel>
          {filtered.map((faq, index) => (
            <div
              key={faq.id}
              className={cn("p-4 sm:p-5", index > 0 && "border-t border-border")}
            >
              {editingId === faq.id ? (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="accent">{faq.projectName}</Badge>
                    </div>
                    <label className="block text-sm">
                      <span className="mb-1 block text-xs font-medium text-muted">Category</span>
                      <Select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                      >
                        {FAQ_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-muted">Question</span>
                      <Input
                        value={editQuestion}
                        onChange={(e) => setEditQuestion(e.target.value)}
                        minLength={3}
                        required
                      />
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-muted">Answer</span>
                      <textarea
                        value={editAnswer}
                        onChange={(e) => setEditAnswer(e.target.value)}
                        rows={3}
                        minLength={3}
                        required
                        className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)]"
                      />
                    </label>
                  </div>
                  {editError ? <p className="text-sm text-danger">{editError}</p> : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="accent"
                      size="sm"
                      disabled={savingEdit}
                      onClick={() => void onSaveEdit(faq)}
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
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="accent">{faq.projectName}</Badge>
                      <Badge tone="neutral">{categoryLabel(faq.category)}</Badge>
                    </div>
                    <h3 className="break-words text-[15px] font-semibold text-ink">{faq.question}</h3>
                    <p className="break-words whitespace-pre-line text-sm leading-relaxed text-muted">
                      {faq.answer}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copyAnswer(faq)}
                    >
                      {copiedId === faq.id ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === faq.id ? "Copied" : "Copy"}
                    </Button>
                    {canManage ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => startEdit(faq)}
                          title="Edit FAQ"
                          aria-label="Edit FAQ"
                        >
                          <Pencil className="h-4 w-4 text-muted" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={deletingId === faq.id}
                          onClick={() => void onDelete(faq)}
                          title="Delete FAQ"
                          aria-label="Delete FAQ"
                        >
                          <Trash2 className="h-4 w-4 text-danger" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          ))}
        </ListPanel>
      )}
    </div>
  );
}
