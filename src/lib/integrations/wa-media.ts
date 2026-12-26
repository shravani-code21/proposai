import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const WA_MEDIA_ROOT = path.resolve(process.cwd(), ".data", "whatsapp");

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
  "audio/ogg": ".ogg",
  "audio/opus": ".ogg",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/webm": ".webm",
  "video/mp4": ".mp4",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".webm": "audio/webm",
  ".mp4": "video/mp4",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function safeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 100);
}

export function resolveWaMediaPath(storageKey: string): string {
  if (!storageKey || storageKey.includes("\0")) {
    throw new Error("Invalid media key");
  }
  const resolved = path.resolve(WA_MEDIA_ROOT, storageKey);
  const rel = path.relative(WA_MEDIA_ROOT, resolved);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Invalid media key");
  }
  return resolved;
}

export function waMediaApiUrl(storageKey: string): string {
  return `/api/whatsapp/media?key=${encodeURIComponent(storageKey)}`;
}

export async function putWaMedia(input: {
  tenantId: string;
  fileName: string;
  mimeType: string;
  bytes: Buffer;
}) {
  const safeTenant = safeSegment(input.tenantId);
  const baseMime = input.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  const rawExt = path.extname(input.fileName).toLowerCase();
  const ext = EXT_BY_MIME[baseMime] || (MIME_BY_EXT[rawExt] ? rawExt : ".bin");
  const safeBase = safeSegment(path.basename(input.fileName, rawExt)) || "file";
  const key = `${safeTenant}/${randomUUID().slice(0, 12)}-${safeBase}${ext}`;
  const full = resolveWaMediaPath(key);

  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, input.bytes);

  return {
    storageKey: key,
    url: waMediaApiUrl(key),
    mimeType: MIME_BY_EXT[ext] ?? baseMime ?? "application/octet-stream",
    sizeBytes: input.bytes.length,
  };
}

export async function readWaMedia(storageKey: string) {
  const full = resolveWaMediaPath(storageKey);
  const [bytes, info] = await Promise.all([readFile(full), stat(full)]);
  const ext = path.extname(storageKey).toLowerCase();
  return {
    bytes,
    size: info.size,
    mimeType: MIME_BY_EXT[ext] ?? "application/octet-stream",
  };
}
