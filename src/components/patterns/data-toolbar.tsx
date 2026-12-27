"use client";

import { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

export type FilterOption = {
  key: string;
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
};

export function DataToolbar({
  search,
  onSearchChange,
  searchPlaceholder = "Search…",
  debounceMs = 200,
  filters = [],
  onExport,
  canExport = true,
  extra,
  className,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  debounceMs?: number;
  filters?: FilterOption[];
  onExport?: () => void;
  canExport?: boolean;
  extra?: React.ReactNode;
  className?: string;
}) {
  const [draft, setDraft] = useState(search);
  const debounced = useDebouncedValue(draft, debounceMs);

  // Sync external clears/resets into the local input
  useEffect(() => {
    setDraft(search);
  }, [search]);

  useEffect(() => {
    if (debounced !== search) {
      onSearchChange(debounced);
    }
  }, [debounced, search, onSearchChange]);

  return (
    <div className={cn("mb-4 space-y-3", className)}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" />
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-11 pl-10 sm:h-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extra}
          {onExport ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExport}
              disabled={!canExport}
              title={canExport ? "Export CSV" : "Export not allowed for your role"}
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
          ) : null}
        </div>
      </div>
      {filters.length > 0 ? (
        <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {filters.map((f) => (
            <Select
              key={f.key}
              value={f.value}
              onChange={(e) => f.onChange(e.target.value)}
              className="h-10 w-auto shrink-0 min-w-[132px] text-[13.5px] sm:h-9 sm:min-w-[140px] sm:text-[13px]"
              aria-label={f.label}
            >
              <option value="">{f.label}: All</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          ))}
        </div>
      ) : null}
    </div>
  );
}
