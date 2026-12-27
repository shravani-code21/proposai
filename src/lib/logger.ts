type LogLevel = "info" | "warn" | "error";

export type LogFields = Record<string, string | number | boolean | null | undefined>;

/**
 * Lightweight structured JSON logger for Vercel / cloud log drains.
 * Never pass passwords, tokens, cookies, or secrets in fields.
 */
export function logEvent(level: LogLevel, event: string, fields: LogFields = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "propos-ai",
    event,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/** Measure an async server operation and emit structured latency (for p95 dashboards). */
export async function withTiming<T>(
  event: string,
  fn: () => Promise<T>,
  fields: LogFields = {},
): Promise<{ result: T; durationMs: number }> {
  const start = performance.now();
  try {
    const result = await fn();
    const durationMs = Math.round((performance.now() - start) * 10) / 10;
    logEvent("info", event, { ...fields, durationMs, ok: true });
    return { result, durationMs };
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 10) / 10;
    logEvent("error", event, {
      ...fields,
      durationMs,
      ok: false,
      error: err instanceof Error ? err.message : "unknown",
    });
    throw err;
  }
}
