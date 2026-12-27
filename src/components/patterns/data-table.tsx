import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";

export type Column<T> = {
  key: string;
  header: string;
  className?: string;
  render: (row: T) => React.ReactNode;
};

const ACTION_KEYS = new Set(["action", "open", "export", "edit"]);

/** Server-safe responsive table: stacked cards on mobile (<640px), full table on sm+. For row clicks, use InteractiveDataTable instead. */
export function DataTable<T extends { id: string }>({
  columns,
  rows,
  emptyTitle = "No results",
  emptyDescription = "Try adjusting search or filters.",
  className,
}: {
  columns: Column<T>[];
  rows: T[];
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
      <div className={cn("ios-stagger space-y-2.5 sm:hidden", className)}>
        {rows.map((row) => (
          <div
            key={row.id}
            className="panel ios-press rounded-2xl px-3.5 py-3 shadow-[var(--shadow-sm)] active:bg-bg/70"
          >
            {primaryCol ? (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 text-[13.5px] font-semibold text-ink">
                  {primaryCol.render(row)}
                </div>
              </div>
            ) : null}

            {detailCols.length > 0 ? (
              <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border/70 pt-2.5">
                {detailCols.map((col) => (
                  <div key={col.key} className="min-w-0">
                    <dt className="text-[10.5px] font-medium text-muted">{col.header}</dt>
                    <dd className="mt-0.5 break-words text-[12px] text-ink">
                      {col.render(row)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {actionCols.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2.5 border-t border-border/70 pt-2.5">
                {actionCols.map((col) => (
                  <div key={col.key} className="text-[11.5px] font-semibold">
                    {col.render(row)}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {/* Desktop / Tablet Table */}
      <div className={cn("panel-flush hidden sm:block", className)}>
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
                  className="data-row border-b border-border/80 last:border-0 transition-colors"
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
