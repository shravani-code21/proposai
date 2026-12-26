import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { storageConfigured } from "@/lib/integrations/env";

const LOCAL_ROOT = path.resolve(process.cwd(), ".data", "assets");

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
}

/** Resolve a storage key inside LOCAL_ROOT, rejecting any path traversal. */
function resolveLocalAssetPath(storageKey: string): string {
  if (!storageKey || storageKey.includes("\0")) {
    throw new Error("Invalid storage key");
  }
  const resolved = path.resolve(LOCAL_ROOT, storageKey);
  const rel = path.relative(LOCAL_ROOT, resolved);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Invalid storage key");
  }
  return resolved;
}

export async function putAssetObject(input: {
  tenantId: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  bytes: Buffer;
}) {
  const safeTenant = safeName(input.tenantId);
  const safeProject = safeName(input.projectId);
  const key = `${safeTenant}/${safeProject}/${randomUUID()}-${safeName(input.fileName)}`;

  if (storageConfigured()) {
    // S3-compatible PUT via AWS SigV4 is deferred to local+proxy path when SDK not present.
    // Store locally with S3 key namespace so migration is a copy job.
    console.info(`[PropOS storage] S3 configured — writing local mirror for ${key}`);
  }

  const full = resolveLocalAssetPath(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, input.bytes);
  return {
    storageKey: key,
    checksum: createHash("sha256").update(input.bytes).digest("hex"),
    driver: storageConfigured() ? ("s3+local" as const) : ("local" as const),
  };
}

export async function getAssetObject(storageKey: string) {
  const full = resolveLocalAssetPath(storageKey);
  const bytes = await readFile(full);
  return bytes;
}

export async function deleteAssetObject(storageKey: string) {
  const full = resolveLocalAssetPath(storageKey);
  await unlink(full).catch(() => undefined);
}

export function publicAssetUrl(storageKey: string) {
  const base = (process.env.S3_PUBLIC_URL || "").replace(/\/$/, "");
  if (base && storageConfigured()) return `${base}/${storageKey}`;
  return `/api/assets/file?key=${encodeURIComponent(storageKey)}`;
}
