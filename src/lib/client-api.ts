export type ApiResult<T = Record<string, unknown>> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** JSON fetch for client components; enforces timeout and normalises errors to a message. */
export async function sendJson<T = Record<string, unknown>>(
  url: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body: unknown,
  opts?: { timeoutMs?: number },
): Promise<ApiResult<T>> {
  const timeoutMs = opts?.timeoutMs ?? 15_000;
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? `Request failed (${res.status})` };
    return { ok: true, data };
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      return { ok: false, error: "Request timed out. Please try again." };
    }
    return { ok: false, error: "Network error" };
  }
}

/** `datetime-local` value → ISO string with timezone. */
export function localInputToIso(value: string) {
  return new Date(value).toISOString();
}

/** Date → `datetime-local` input value in the browser's timezone. */
export function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
