import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const RECORDINGS_ROOT = path.resolve(process.cwd(), ".data", "recordings");

const ALLOWED_EXT_BY_MIME: Record<string, string> = {
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/opus": ".ogg",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".aac",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "video/webm": ".webm",
};

const MIME_BY_EXT: Record<string, string> = {
  ".webm": "audio/webm",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".wav": "audio/wav",
};

function safeSegment(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 100);
}

/** Resolve a recording storage key inside RECORDINGS_ROOT, rejecting path traversal. */
export function resolveRecordingPath(storageKey: string): string {
  if (!storageKey || storageKey.includes("\0")) {
    throw new Error("Invalid recording key");
  }
  const resolved = path.resolve(RECORDINGS_ROOT, storageKey);
  const rel = path.relative(RECORDINGS_ROOT, resolved);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Invalid recording key");
  }
  return resolved;
}

export function isAllowedAudioFile(mimeType: string, fileName: string): boolean {
  const baseMime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (ALLOWED_EXT_BY_MIME[baseMime]) return true;
  const ext = path.extname(fileName).toLowerCase();
  return Boolean(MIME_BY_EXT[ext]);
}

export function mimeTypeForRecordingKey(storageKey: string): string {
  const ext = path.extname(storageKey).toLowerCase();
  return MIME_BY_EXT[ext] ?? "audio/webm";
}

export function recordingApiUrl(storageKey: string): string {
  return `/api/recordings/file?key=${encodeURIComponent(storageKey)}`;
}

export function extractRecordingKey(recordingUrl: string | null | undefined): string | null {
  if (!recordingUrl || !recordingUrl.startsWith("/api/recordings/file?")) return null;
  try {
    const parsed = new URL(recordingUrl, "http://localhost");
    return parsed.searchParams.get("key");
  } catch {
    return null;
  }
}

export async function putCallRecording(input: {
  tenantId: string;
  callLogId: string;
  fileName: string;
  mimeType: string;
  bytes: Buffer;
}) {
  const safeTenant = safeSegment(input.tenantId);
  const safeCall = safeSegment(input.callLogId);
  const baseMime = input.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  const rawExt = path.extname(input.fileName).toLowerCase();
  const ext = ALLOWED_EXT_BY_MIME[baseMime] || (MIME_BY_EXT[rawExt] ? rawExt : ".webm");
  const key = `${safeTenant}/${safeCall}-${randomUUID().slice(0, 8)}${ext}`;
  const full = resolveRecordingPath(key);

  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, input.bytes);

  return {
    storageKey: key,
    url: recordingApiUrl(key),
    mimeType: MIME_BY_EXT[ext] ?? "audio/webm",
    sizeBytes: input.bytes.length,
  };
}

export async function readCallRecording(storageKey: string) {
  const full = resolveRecordingPath(storageKey);
  const [bytes, info] = await Promise.all([readFile(full), stat(full)]);
  return {
    bytes,
    size: info.size,
    mimeType: mimeTypeForRecordingKey(storageKey),
  };
}
