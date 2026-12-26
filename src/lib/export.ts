export type CsvColumn<T extends Record<string, unknown>> = {
  key: keyof T & string;
  header: string;
  format?: (value: T[keyof T], row: T) => string;
};

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv<T extends Record<string, unknown>>(
  rows: T[],
  columns: CsvColumn<T>[],
): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(",");
  const body = rows.map((row) =>
    columns
      .map((col) => {
        const raw = row[col.key];
        const formatted = col.format
          ? col.format(raw as T[keyof T], row)
          : raw;
        return escapeCsvCell(formatted);
      })
      .join(","),
  );
  return [headerLine, ...body].join("\r\n");
}

export type ExportLogMeta = {
  entityType?: string;
  label?: string;
  rowCount?: number;
};

/** Trigger a CSV download in the browser and log the export. No-op on the server. */
export function downloadCsv(
  filename: string,
  csvContent: string,
  meta?: ExportLogMeta,
): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const downloadName = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", downloadName);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  const entityType =
    meta?.entityType?.trim() ||
    filename.replace(/\.csv$/i, "").replace(/[^a-z0-9_-]+/gi, "_") ||
    "export";
  const label = meta?.label?.trim() || downloadName;
  const rowCount =
    typeof meta?.rowCount === "number" && Number.isFinite(meta.rowCount)
      ? Math.max(0, Math.floor(meta.rowCount))
      : Math.max(0, csvContent ? csvContent.split(/\r?\n/).length - 1 : 0);

  void fetch("/api/exports/log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      entityType,
      label,
      format: "csv",
      rowCount,
    }),
    keepalive: true,
  }).catch(() => {});
}