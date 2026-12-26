"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListPanel } from "@/components/patterns/section";
import { timeAgo, type InboxItem } from "@/components/patterns/notification-bell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getPrefDef } from "@/lib/notification-prefs";
import { cn } from "@/lib/utils";

export function InboxList({ initial }: { initial: InboxItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unread = items.filter((i) => !i.readAt).length;
  const shown = filter === "unread" ? items.filter((i) => !i.readAt) : items;

  async function markRead(body: { all: true } | { ids: string[] }) {
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((i) =>
        "all" in body || body.ids.includes(i.id) ? { ...i, readAt: i.readAt ?? now } : i,
      ),
    );
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {(["all", "unread"] as const).map((f) => (
            <Button
              key={f}
              type="button"
              size="sm"
              variant={filter === f ? "accent" : "outline"}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? `All (${items.length})` : `Unread (${unread})`}
            </Button>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={unread === 0}
          onClick={() => void markRead({ all: true })}
        >
          Mark all read
        </Button>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={filter === "unread" ? "No unread alerts" : "No notifications yet"}
          description="New leads, visits, approvals and bookings will show up here."
        />
      ) : (
        <ListPanel>
          {shown.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (!item.readAt) void markRead({ ids: [item.id] });
                if (item.href) router.push(item.href);
              }}
              className={cn(
                "flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-bg",
                i > 0 && "border-t border-border",
                !item.readAt && "bg-accent-soft/40",
              )}
            >
              <span
                className={cn(
                  "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                  item.readAt ? "bg-transparent" : "bg-accent",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold text-ink">{item.title}</span>
                  <span className="text-[12px] text-muted">{timeAgo(item.createdAt)}</span>
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">{item.body}</span>
                <span className="mt-1 block text-[11px] text-muted/80">
                  {getPrefDef(item.type)?.label ?? item.type}
                </span>
              </span>
            </button>
          ))}
        </ListPanel>
      )}
    </div>
  );
}
