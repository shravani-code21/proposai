"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  FileText,
  MessageCircle,
  Paperclip,
  Phone,
  Search,
  Send,
  UserCheck,
  X,
  FolderOpen,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";

type ConversationItem = {
  leadId: string;
  contactName: string;
  phone: string;
  projectId: string;
  projectName: string;
  stage: string;
  assignedToId: string | null;
  assignedToName: string | null;
  unreadCount: number;
  lastMessage: string | null;
  lastDirection: string | null;
  lastStatus: string | null;
  lastMessageAt: string | null;
};

type ChatMessage = {
  id: string;
  direction: string;
  type: string;
  body: string | null;
  mediaUrl: string | null;
  mediaName: string | null;
  mimeType: string | null;
  status: string;
  senderName: string | null;
  createdAt: string;
};

type AssetOption = {
  id: string;
  name: string;
  category: string;
  mimeType: string;
  sizeBytes: number;
};

type ThreadLead = {
  leadId: string;
  contactName: string;
  projectId: string;
  projectName: string;
  stage: string;
  assignedToId: string | null;
  assignedToName: string | null;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

function StatusTick({ status }: { status: string }) {
  if (status === "READ") {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-500" />;
  }
  if (status === "DELIVERED") {
    return <CheckCheck className="h-3.5 w-3.5 text-muted" />;
  }
  if (status === "SENT") {
    return <Check className="h-3.5 w-3.5 text-muted" />;
  }
  if (status === "FAILED") {
    return <span className="text-[10px] font-semibold text-danger">!</span>;
  }
  return <span className="text-[10px] text-muted">queued</span>;
}

export function WhatsAppInboxClient({
  isManager,
  callers,
  initialLeadId,
}: {
  isManager: boolean;
  callers: { id: string; fullName: string }[];
  initialLeadId: string | null;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<string>("disconnected");
  const [isDemo, setIsDemo] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread" | "unassigned">("all");
  const [callerId, setCallerId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [loadingList, setLoadingList] = useState(true);

  const [activeLeadId, setActiveLeadId] = useState<string | null>(initialLeadId);
  const [threadLead, setThreadLead] = useState<ThreadLead | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAssets, setShowAssets] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const loadConversations = useCallback(async () => {
    const qs = new URLSearchParams();
    qs.set("filter", filter);
    if (callerId) qs.set("callerId", callerId);
    if (search.trim()) qs.set("q", search.trim());
    try {
      const res = await fetch(`/api/whatsapp/conversations?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        connectionStatus: string;
        isDemo?: boolean;
        conversations: ConversationItem[];
      };
      setConnectionStatus(data.connectionStatus);
      setIsDemo(Boolean(data.isDemo));
      setConversations(data.conversations);
    } finally {
      setLoadingList(false);
    }
  }, [filter, callerId, search]);

  const loadThread = useCallback(
    async (leadId: string, markRead = false) => {
      try {
        const res = await fetch(`/api/whatsapp/conversations/${leadId}/messages`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 403 || res.status === 404) {
            setError("You don't have access to this customer's chat.");
            setActiveLeadId(null);
          }
          return;
        }
        const data = (await res.json()) as {
          lead: ThreadLead;
          connectionStatus: string;
          assets: AssetOption[];
          messages: ChatMessage[];
        };
        setThreadLead(data.lead);
        setConnectionStatus(data.connectionStatus);
        setAssets(data.assets);
        setMessages(data.messages);

        if (markRead) {
          await fetch(`/api/whatsapp/conversations/${leadId}/read`, {
            method: "POST",
          }).catch(() => undefined);
        }
      } finally {
        setLoadingThread(false);
      }
    },
    [],
  );

  // Initial + polling for chat list (every 4s).
  useEffect(() => {
    void loadConversations();
    const timer = setInterval(() => void loadConversations(), 4000);
    return () => clearInterval(timer);
  }, [loadConversations]);

  function selectConversation(leadId: string | null) {
    setActiveLeadId(leadId);
    setError(null);
    setWarning(null);
    setShowAssets(false);
    setPendingFile(null);
    if (!leadId) {
      setThreadLead(null);
      setMessages([]);
      setAssets([]);
      setLoadingThread(false);
    } else {
      setLoadingThread(true);
    }
  }

  // Initial + polling for open thread (every 3s).
  useEffect(() => {
    if (!activeLeadId) return;
    const init = setTimeout(() => void loadThread(activeLeadId, true), 0);
    const timer = setInterval(() => void loadThread(activeLeadId, false), 3000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, [activeLeadId, loadThread]);

  // Scroll to bottom when new messages arrive.
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  async function sendMessage(assetId?: string) {
    if (!activeLeadId) return;
    if (!assetId && !pendingFile && !draft.trim()) return;

    setSending(true);
    setError(null);
    setWarning(null);

    try {
      let res: Response;
      if (pendingFile) {
        const form = new FormData();
        form.set("file", pendingFile);
        if (draft.trim()) form.set("body", draft.trim());
        res = await fetch(`/api/whatsapp/conversations/${activeLeadId}/messages`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/whatsapp/conversations/${activeLeadId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: draft.trim() || undefined,
            assetId: assetId || undefined,
          }),
        });
      }

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        warning?: string | null;
        message?: ChatMessage;
      } | null;

      if (!res.ok) {
        setError(data?.error || "Could not send message");
        return;
      }

      if (data?.message) {
        setMessages((prev) => [...prev, data.message!]);
      }
      if (data?.warning) setWarning(data.warning);
      setDraft("");
      setPendingFile(null);
      setShowAssets(false);
      void loadConversations();
    } catch {
      setError("Network error while sending message");
    } finally {
      setSending(false);
    }
  }

  async function assignCaller(newAssigneeId: string) {
    if (!activeLeadId || !threadLead || !isManager || !newAssigneeId) return;
    const res = await fetch(`/api/leads/${activeLeadId}/transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetProjectId: threadLead.projectId,
        targetCallerId: newAssigneeId,
      }),
    });
    if (res.ok) {
      await Promise.all([loadThread(activeLeadId, false), loadConversations()]);
    } else {
      setError("Could not assign caller");
    }
  }

  async function simulateNewChat() {
    if (!isManager) return;
    setSimulating(true);
    setError(null);
    try {
      const res = await fetch("/api/whatsapp/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "incoming_new" }),
      });
      const data = (await res.json().catch(() => null)) as {
        leadId?: string;
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || "Could not simulate chat");
        return;
      }
      setFilter("unassigned");
      await loadConversations();
      if (data?.leadId) selectConversation(data.leadId);
    } finally {
      setSimulating(false);
    }
  }

  async function simulateReply() {
    if (!activeLeadId || !isManager) return;
    setSimulating(true);
    setError(null);
    try {
      const res = await fetch("/api/whatsapp/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "incoming_reply", leadId: activeLeadId }),
      });
      if (!res.ok) {
        setError("Could not simulate reply");
        return;
      }
      await Promise.all([loadThread(activeLeadId, false), loadConversations()]);
    } finally {
      setSimulating(false);
    }
  }

  const totalUnread = conversations.reduce((n, c) => n + c.unreadCount, 0);

  return (
    <div className="flex h-[calc(100dvh-9.75rem-env(safe-area-inset-bottom))] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm lg:h-[calc(100dvh-6.25rem)]">
      {/* Top slim bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-success-bg text-success">
            <MessageCircle className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-ink">WhatsApp inbox</h1>
              {totalUnread > 0 ? (
                <Badge tone="success">{totalUnread} unread</Badge>
              ) : null}
            </div>
            <p className="text-[11px] text-muted">
              {isManager
                ? "Manager view — all chats & unassigned queue"
                : "Private view — only your assigned customers"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={connectionStatus === "connected" ? "success" : "warning"}>
            {connectionStatus === "connected"
              ? isDemo
                ? "Demo Linked"
                : "QR Linked"
              : "QR Offline"}
          </Badge>
          {isManager ? (
            <button
              type="button"
              disabled={simulating}
              onClick={() => void simulateNewChat()}
              className="rounded-lg border border-border bg-bg px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
            >
              + Demo chat
            </button>
          ) : null}
          {isManager ? (
            <Link
              href="/admin/whatsapp"
              className="text-xs font-medium text-accent hover:underline"
            >
              {connectionStatus === "connected" ? "Manage link" : "Scan QR"}
            </Link>
          ) : null}
        </div>
      </div>

      {/* Split-pane body (desktop side-by-side, mobile full-screen swap) */}
      <div className="grid min-h-0 flex-1 md:grid-cols-[330px_1fr]">
        {/* LEFT: Chat list */}
        <aside
          className={cn(
            "flex min-h-0 flex-col border-r border-border bg-surface",
            activeLeadId ? "hidden md:flex" : "flex",
          )}
        >
          <div className="space-y-2 border-b border-border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer or message…"
                className="h-9 w-full rounded-xl border border-border bg-bg pl-8 pr-3 text-xs text-ink placeholder:text-muted-2 focus-visible:border-accent focus-visible:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "unread", ...(isManager ? ["unassigned"] : [])] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab as "all" | "unread" | "unassigned")}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                      filter === tab
                        ? "bg-accent text-white"
                        : "bg-bg text-muted hover:text-ink",
                    )}
                  >
                    {tab === "all"
                      ? "All"
                      : tab === "unread"
                        ? "Unread"
                        : "Unassigned queue"}
                  </button>
                ),
              )}
            </div>

            {isManager && callers.length > 0 && filter !== "unassigned" ? (
              <Select
                value={callerId}
                onChange={(e) => setCallerId(e.target.value)}
                className="h-8 text-xs"
              >
                <option value="">All callers</option>
                {callers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>

          <div className="mobile-scroll min-h-0 flex-1 overflow-y-auto">
            {loadingList ? (
              <p className="p-6 text-center text-xs text-muted">Loading chats…</p>
            ) : conversations.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <MessageCircle className="mx-auto h-8 w-8 text-muted-2" />
                <p className="mt-2 text-xs font-medium text-ink">No conversations found</p>
                <p className="mt-1 text-[11px] text-muted">
                  {filter === "unassigned"
                    ? "No unassigned WhatsApp leads right now."
                    : "Assigned customers will appear here automatically."}
                </p>
              </div>
            ) : (
              conversations.map((c) => {
                const selected = c.leadId === activeLeadId;
                return (
                  <button
                    key={c.leadId}
                    type="button"
                    onClick={() => selectConversation(c.leadId)}
                    className={cn(
                      "flex w-full items-start gap-3 border-b border-border/60 px-3.5 py-3 text-left transition-colors hover:bg-bg",
                      selected && "bg-accent-soft/70",
                    )}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">
                      {initials(c.contactName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {c.contactName}
                        </p>
                        {c.lastMessageAt ? (
                          <span className="shrink-0 text-[10px] text-muted">
                            {formatDate(c.lastMessageAt, "dd MMM")}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-muted">
                        {c.lastMessage ?? `${c.projectName} · No messages yet`}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] text-muted-2">
                          {c.projectName}
                          {isManager
                            ? ` · ${c.assignedToName ?? "Unassigned"}`
                            : ""}
                        </span>
                        {c.unreadCount > 0 ? (
                          <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {c.unreadCount}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT: Active chat */}
        <section
          className={cn(
            "flex min-h-0 flex-col bg-[#f4f6f8] dark:bg-bg",
            !activeLeadId ? "hidden md:flex" : "flex",
          )}
        >
          {!activeLeadId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-bg text-success">
                <MessageCircle className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-ink">
                Select a customer to chat
              </h2>
              <p className="mt-1 max-w-xs text-xs text-muted">
                All messages go through your company&apos;s single linked WhatsApp number,
                while each caller only sees their own assigned customers.
              </p>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => selectConversation(null)}
                    className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink md:hidden"
                    aria-label="Back to chats"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">
                    {initials(threadLead?.contactName ?? "?")}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {threadLead?.contactName ?? "Loading…"}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {threadLead?.projectName}
                      {threadLead?.assignedToName
                        ? ` · ${threadLead.assignedToName}`
                        : " · Unassigned"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isManager && threadLead ? (
                    <div className="flex items-center gap-1.5">
                      <UserCheck className="hidden h-3.5 w-3.5 text-muted sm:block" />
                      <Select
                        value={threadLead.assignedToId ?? ""}
                        onChange={(e) => void assignCaller(e.target.value)}
                        className="h-8 w-36 text-xs"
                      >
                        <option value="" disabled>
                          Assign caller…
                        </option>
                        {callers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.fullName}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : null}
                  {isManager && activeLeadId ? (
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => void simulateReply()}
                      className="rounded-lg border border-border bg-bg px-2 py-1.5 text-[11px] font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      + Reply
                    </button>
                  ) : null}
                  {activeLeadId ? (
                    <Link
                      href={`/leads/${activeLeadId}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-bg"
                    >
                      <Phone className="h-3 w-3 text-accent" />
                      <span className="hidden sm:inline">Lead</span>
                    </Link>
                  ) : null}
                </div>
              </div>

              {/* Messages scroll area */}
              <div className="mobile-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3.5 sm:px-5 sm:py-4">
                {loadingThread && messages.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted">Loading messages…</p>
                ) : messages.length === 0 ? (
                  <div className="mx-auto my-10 max-w-xs rounded-xl bg-surface px-4 py-3 text-center text-xs text-muted shadow-sm">
                    No messages yet. Say hello or share a project PDF brochure below.
                  </div>
                ) : (
                  messages.map((m) => {
                    const outbound = m.direction === "OUTBOUND";
                    return (
                      <div
                        key={m.id}
                        className={cn("flex", outbound ? "justify-end" : "justify-start")}
                      >
                        <div
                          className={cn(
                            "max-w-[82%] rounded-2xl px-3.5 py-2 shadow-sm sm:max-w-[68%]",
                            outbound
                              ? "rounded-br-sm bg-[#dcf8c6] text-[#111b21]"
                              : "rounded-bl-sm bg-white text-[#111b21]",
                          )}
                        >
                          {outbound && m.senderName ? (
                            <p className="mb-0.5 text-[10px] font-semibold text-emerald-800/80">
                              {m.senderName}
                            </p>
                          ) : null}

                          {m.mediaUrl ? (
                            <div className="mb-1.5">
                              {m.type === "IMAGE" ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={m.mediaUrl}
                                  alt={m.mediaName || "image"}
                                  loading="lazy"
                                  decoding="async"
                                  className="max-h-64 w-auto rounded-lg object-cover"
                                />
                              ) : m.type === "AUDIO" ? (
                                <audio
                                  src={m.mediaUrl}
                                  controls
                                  preload="metadata"
                                  className="h-9 w-56 max-w-full"
                                />
                              ) : m.type === "VIDEO" ? (
                                <video
                                  src={m.mediaUrl}
                                  controls
                                  preload="metadata"
                                  className="max-h-64 rounded-lg"
                                />
                              ) : (
                                <a
                                  href={m.mediaUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex items-center gap-2 rounded-lg bg-black/5 px-3 py-2 text-xs font-medium text-[#111b21] hover:bg-black/10"
                                >
                                  <FileText className="h-4 w-4 shrink-0 text-accent" />
                                  <span className="truncate">
                                    {m.mediaName || "Document"}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                                </a>
                              )}
                            </div>
                          ) : null}

                          {m.body ? (
                            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                              {m.body}
                            </p>
                          ) : null}

                          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-black/50">
                            <span>{formatDate(m.createdAt, "HH:mm")}</span>
                            {outbound ? <StatusTick status={m.status} /> : null}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Project brochure picker drawer */}
              {showAssets ? (
                <div className="border-t border-border bg-surface px-3 py-2.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">
                      Share project PDF / brochure
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAssets(false)}
                      className="rounded p-1 text-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {assets.length === 0 ? (
                    <p className="text-xs text-muted">
                      No project assets uploaded yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {assets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          disabled={sending}
                          onClick={() => void sendMessage(asset.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-ink hover:border-accent hover:bg-accent-soft"
                        >
                          <FileText className="h-3.5 w-3.5 text-accent" />
                          <span className="max-w-[180px] truncate">{asset.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* Pending uploaded file pill */}
              {pendingFile ? (
                <div className="flex items-center justify-between gap-2 border-t border-border bg-accent-soft/50 px-3 py-1.5 text-xs">
                  <span className="truncate font-medium text-ink">
                    📎 {pendingFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingFile(null)}
                    className="text-muted hover:text-danger"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              {warning ? (
                <div className="border-t border-warning/25 bg-warning-bg px-3 py-1.5 text-[11px] text-warning">
                  {warning}
                </div>
              ) : null}
              {error ? (
                <div className="border-t border-danger/25 bg-danger-bg px-3 py-1.5 text-[11px] text-danger">
                  {error}
                </div>
              ) : null}

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex shrink-0 items-center gap-1.5 border-t border-border bg-surface px-2.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5"
              >
                <button
                  type="button"
                  onClick={() => setShowAssets((v) => !v)}
                  title="Share project brochure / PDF"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-bg hover:text-accent active:bg-bg"
                >
                  <FolderOpen className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach file or photo"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-bg hover:text-accent active:bg-bg"
                >
                  <Paperclip className="h-5 w-5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setPendingFile(f);
                    e.target.value = "";
                  }}
                />
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type a message…"
                  className="h-10 min-w-0 flex-1 rounded-full border border-border bg-bg px-3.5 text-base text-ink placeholder:text-muted-2 focus-visible:border-accent focus-visible:outline-none sm:px-4 sm:text-sm"
                />
                <Button
                  type="submit"
                  variant="accent"
                  size="icon"
                  disabled={sending || (!draft.trim() && !pendingFile)}
                  className="h-10 w-10 shrink-0 rounded-full"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
