"use client";

import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import type { Column } from "@/components/patterns/data-table";

export type { Column };

const ACTION_KEYS = new Set(["action", "open", "export", "edit"]);

/** Client table with mobile card stacking (<640px) and optional row click navigation. */
export function InteractiveDataTable<T extends { id: string }>({
  columns,
  rows,
  onRowClick,
  emptyTitle = "No results",
  emptyDescription = "Try adjusting search or filters.",
  className,
}: {
  columns: Column<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}) {
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const primaryCol = columns[0];
  const actionCols = columns.filter(
    (c, idx) => idx > 0 && ACTION_KEYS.has(c.key.toLowerCase()),
  );
  const detailCols = columns.filter(
    (c, idx) => idx > 0 && !ACTION_KEYS.has(c.key.toLowerCase()),
  );

  return (
    <>
      {/* Mobile Card List */}
      <div className={cn("space-y-3 sm:hidden", className)}>
        {rows.map((row) => (
          <div
            key={row.id}
            role={onRowClick ? "link" : undefined}
            tabIndex={onRowClick ? 0 : undefined}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={
              onRowClick
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onRowClick(row);
                    }
                  }
                : undefined
            }
            className={cn(
              "panel px-4 py-3.5 shadow-[var(--shadow-sm)] transition-colors",
              onRowClick && "cursor-pointer active:bg-accent-soft/40",
            )}
          >
            {primaryCol ? (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 text-[15px] font-semibold text-ink">
                  {primaryCol.render(row)}
                </div>
              </div>
            ) : null}

            {detailCols.length > 0 ? (
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-border/70 pt-3">
                {detailCols.map((col) => (
                  <div key={col.key} className="min-w-0">
                    <dt className="text-[11px] font-medium text-muted">{col.header}</dt>
                    <dd className="mt-0.5 break-words text-[13px] text-ink">
                      {col.render(row)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {actionCols.length > 0 ? (
              <div
                className="mt-3 flex flex-wrap items-center justify-end gap-3 border-t border-border/70 pt-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                {actionCols.map((col) => (
                  <div key={col.key} className="text-xs font-semibold">
                    {col.render(row)}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {/* Desktop / Tablet Table */}
      <div className={cn("panel hidden overflow-hidden sm:block", className)}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      "px-4 py-3 text-[12px] font-medium text-muted",
                      col.className,
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    "data-row border-b border-border/80 last:border-0 transition-colors",
                    onRowClick && "cursor-pointer hover:bg-accent-soft/40",
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  role={onRowClick ? "link" : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn("px-4 py-3.5 text-ink", col.className)}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
