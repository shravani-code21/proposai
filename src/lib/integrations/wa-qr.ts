import path from "node:path";
import { mkdir, rm } from "node:fs/promises";
import type { WASocket, proto } from "@whiskeysockets/baileys";
import { prisma } from "@/lib/db";
import { upsertIntegrationStatus } from "@/lib/integrations/catalog";
import { notifyRoles, notifyUsers } from "@/lib/integrations/notify";
import { putWaMedia } from "@/lib/integrations/wa-media";
import { MANAGER_ROLES } from "@/lib/rbac";

export type WaQrConnectionStatus =
  | "disconnected"
  | "connecting"
  | "qr"
  | "connected"
  | "error";

export type WaQrSnapshot = {
  status: WaQrConnectionStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  lastError: string | null;
  connectedAt: string | null;
  isDemo?: boolean;
};

type TenantSession = {
  tenantId: string;
  socket: WASocket | null;
  status: WaQrConnectionStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  lastError: string | null;
  connectedAt: string | null;
  starting: boolean;
  manualStop: boolean;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
};

const globalStore = globalThis as unknown as {
  __proposWaSessions?: Map<string, TenantSession>;
};

function sessionsMap() {
  if (!globalStore.__proposWaSessions) {
    globalStore.__proposWaSessions = new Map();
  }
  return globalStore.__proposWaSessions;
}

function getOrCreateSession(tenantId: string): TenantSession {
  const map = sessionsMap();
  let session = map.get(tenantId);
  if (!session) {
    session = {
      tenantId,
      socket: null,
      status: "disconnected",
      qrDataUrl: null,
      phoneNumber: null,
      displayName: null,
      lastError: null,
      connectedAt: null,
      starting: false,
      manualStop: false,
      reconnectTimer: null,
    };
    map.set(tenantId, session);
  }
  return session;
}

function sessionDir(tenantId: string) {
  const safe = tenantId.replace(/[^a-zA-Z0-9._-]+/g, "_");
  return path.resolve(process.cwd(), ".data", "wa-session", safe);
}

function normalizeToE164(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
  return `+${digits}`;
}

function toWhatsAppJid(rawPhone: string): string {
  let digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  else if (digits.startsWith("0") && digits.length === 11) digits = `91${digits.slice(1)}`;
  return `${digits}@s.whatsapp.net`;
}

function lastTenDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function phoneFromJid(jid: string | null | undefined, altJid?: string | null): string | null {
  const candidate = [jid, altJid].find(
    (j) => typeof j === "string" && j.endsWith("@s.whatsapp.net"),
  );
  if (!candidate) return null;
  const userPart = candidate.split("@")[0]?.split(":")[0] ?? "";
  const digits = userPart.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

function mapAckStatus(status: number | null | undefined): string | null {
  switch (status) {
    case 0:
      return "FAILED";
    case 1:
      return "QUEUED";
    case 2:
      return "SENT";
    case 3:
      return "DELIVERED";
    case 4:
    case 5:
      return "READ";
    default:
      return null;
  }
}

function unwrapMessage(msg: proto.IMessage | null | undefined): proto.IMessage | null {
  if (!msg) return null;
  if (msg.ephemeralMessage?.message) return unwrapMessage(msg.ephemeralMessage.message);
  if (msg.viewOnceMessage?.message) return unwrapMessage(msg.viewOnceMessage.message);
  if (msg.viewOnceMessageV2?.message) return unwrapMessage(msg.viewOnceMessageV2.message);
  if (msg.documentWithCaptionMessage?.message) {
    return unwrapMessage(msg.documentWithCaptionMessage.message);
  }
  return msg;
}

export function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

const SERVERLESS_MSG =
  "QR-linked WhatsApp requires a persistent always-on Node server (Vercel serverless has a read-only disk and stops background sockets). Run locally with npm run dev for a live QR demo, deploy to an always-on VPS, or switch to Official Meta WhatsApp Cloud API.";

export function getWaQrState(tenantId: string): WaQrSnapshot {
  if (isServerlessRuntime()) {
    return {
      status: "error",
      qrDataUrl: null,
      phoneNumber: null,
      displayName: null,
      lastError: SERVERLESS_MSG,
      connectedAt: null,
    };
  }
  const s = getOrCreateSession(tenantId);
  return {
    status: s.status,
    qrDataUrl: s.qrDataUrl,
    phoneNumber: s.phoneNumber,
    displayName: s.displayName,
    lastError: s.lastError,
    connectedAt: s.connectedAt,
  };
}

/**
 * Find an existing lead for this phone number, or auto-create a new Contact +
 * ProjectLead with `assignedToId: null` so unknown senders land in the
 * Unassigned Manager Queue.
 */
async function resolveOrCreateLeadForSender(input: {
  tenantId: string;
  phoneDigits: string;
  pushName?: string | null;
}) {
  const tail = lastTenDigits(input.phoneDigits);
  const existing = await prisma.projectLead.findFirst({
    where: {
      tenantId: input.tenantId,
      contact: { phone: { endsWith: tail } },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, assignedToId: true, contact: { select: { fullName: true } } },
  });
  if (existing) {
    return { lead: existing, isNew: false as const };
  }

  const project =
    (await prisma.project.findFirst({
      where: { tenantId: input.tenantId, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    })) ??
    (await prisma.project.findFirst({
      where: { tenantId: input.tenantId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }));

  if (!project) return null;

  const formattedPhone = normalizeToE164(input.phoneDigits);
  let contact = await prisma.contact.findFirst({
    where: { tenantId: input.tenantId, phone: { endsWith: tail } },
    select: { id: true, fullName: true },
  });

  if (!contact) {
    contact = await prisma.contact.create({
      data: {
        tenantId: input.tenantId,
        fullName: input.pushName?.trim() || `WhatsApp ${tail}`,
        phone: formattedPhone,
        source: "WHATSAPP",
      },
      select: { id: true, fullName: true },
    });
  }

  // Strictly unassigned — lands in the Manager Queue!
  const lead = await prisma.projectLead.create({
    data: {
      tenantId: input.tenantId,
      projectId: project.id,
      contactId: contact.id,
      assignedToId: null,
      stage: "NEW",
      source: "WHATSAPP",
      callStatus: "OPEN",
      notes: "Created automatically from incoming WhatsApp message.",
    },
    select: { id: true, assignedToId: true, contact: { select: { fullName: true } } },
  });

  return { lead, isNew: true as const, projectName: project.name };
}

async function handleIncomingMessage(
  session: TenantSession,
  raw: proto.IWebMessageInfo,
  downloadMediaMessage: typeof import("@whiskeysockets/baileys").downloadMediaMessage,
) {
  const key = raw.key;
  if (!key?.remoteJid) return;
  // Ignore group chats, status broadcasts, newsletters.
  if (
    key.remoteJid.endsWith("@g.us") ||
    key.remoteJid === "status@broadcast" ||
    key.remoteJid.endsWith("@newsletter")
  ) {
    return;
  }

  const externalId = key.id ? `waqr:${key.id}` : null;
  if (externalId) {
    const dup = await prisma.whatsAppMessage.findUnique({
      where: { externalId },
      select: { id: true },
    });
    if (dup) return;
  }

  const keyWithAlt = key as { remoteJidAlt?: string | null };
  const phoneDigits = phoneFromJid(key.remoteJid, keyWithAlt.remoteJidAlt);
  if (!phoneDigits) return;

  const content = unwrapMessage(raw.message);
  if (!content) return;

  let type: "TEXT" | "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" = "TEXT";
  let body: string | null = null;
  let mediaMime = "application/octet-stream";
  let mediaName = "attachment";
  let hasMedia = false;

  if (content.conversation) {
    body = content.conversation;
  } else if (content.extendedTextMessage?.text) {
    body = content.extendedTextMessage.text;
  } else if (content.imageMessage) {
    type = "IMAGE";
    body = content.imageMessage.caption || null;
    mediaMime = content.imageMessage.mimetype || "image/jpeg";
    mediaName = "photo.jpg";
    hasMedia = true;
  } else if (content.documentMessage) {
    type = "DOCUMENT";
    body = content.documentMessage.caption || null;
    mediaMime = content.documentMessage.mimetype || "application/pdf";
    mediaName = content.documentMessage.fileName || "document.pdf";
    hasMedia = true;
  } else if (content.audioMessage) {
    type = "AUDIO";
    mediaMime = content.audioMessage.mimetype || "audio/ogg";
    mediaName = "voice-note.ogg";
    hasMedia = true;
  } else if (content.videoMessage) {
    type = "VIDEO";
    body = content.videoMessage.caption || null;
    mediaMime = content.videoMessage.mimetype || "video/mp4";
    mediaName = "video.mp4";
    hasMedia = true;
  } else {
    // Ignore protocol / reaction / key-distribution messages.
    return;
  }

  const direction = key.fromMe ? "OUTBOUND" : "INBOUND";
  const resolved = await resolveOrCreateLeadForSender({
    tenantId: session.tenantId,
    phoneDigits,
    pushName: raw.pushName,
  });
  if (!resolved) return;

  let mediaUrl: string | null = null;
  if (hasMedia && session.socket) {
    try {
      const buf = (await downloadMediaMessage(
        raw as Parameters<typeof downloadMediaMessage>[0],
        "buffer",
        {},
      )) as Buffer;
      if (buf && buf.length > 0 && buf.length <= 25 * 1024 * 1024) {
        const stored = await putWaMedia({
          tenantId: session.tenantId,
          fileName: mediaName,
          mimeType: mediaMime,
          bytes: buf,
        });
        mediaUrl = stored.url;
        mediaMime = stored.mimeType;
      }
    } catch (e) {
      console.error("[PropOS WA-QR] media download failed", e);
    }
  }

  const tsSec = Number(raw.messageTimestamp ?? 0);
  const createdAt = tsSec > 0 ? new Date(tsSec * 1000) : new Date();

  const saved = await prisma.whatsAppMessage.create({
    data: {
      tenantId: session.tenantId,
      projectLeadId: resolved.lead.id,
      direction,
      type,
      body,
      mediaUrl,
      mediaName: hasMedia ? mediaName : null,
      mimeType: hasMedia ? mediaMime : null,
      externalId,
      status: direction === "INBOUND" ? "DELIVERED" : "SENT",
      readByAgentAt: direction === "OUTBOUND" ? new Date() : null,
      createdAt,
    },
  });

  await prisma.projectLead.update({
    where: { id: resolved.lead.id },
    data: { lastContactAt: saved.createdAt },
  });

  if (direction === "INBOUND") {
    const preview = body || `[${type.toLowerCase()}]`;
    if (resolved.lead.assignedToId) {
      await notifyUsers({
        tenantId: session.tenantId,
        userIds: [resolved.lead.assignedToId],
        type: "lead-assign",
        title: `WhatsApp · ${resolved.lead.contact.fullName}`,
        body: preview.slice(0, 140),
        href: `/whatsapp?lead=${resolved.lead.id}`,
      });
    } else {
      await notifyRoles({
        tenantId: session.tenantId,
        roles: MANAGER_ROLES,
        type: "lead-unassigned",
        title: resolved.isNew
          ? `New WhatsApp lead · ${resolved.lead.contact.fullName}`
          : `Unassigned WhatsApp · ${resolved.lead.contact.fullName}`,
        body: `${preview.slice(0, 120)} · Assign a caller from the WhatsApp inbox.`,
        href: `/whatsapp?lead=${resolved.lead.id}`,
      });
    }
  }
}

/** Read persistent Demo WhatsApp connection stored in IntegrationAccount (works on Vercel serverless). */
export async function getWaEffectiveState(tenantId: string): Promise<WaQrSnapshot> {
  if (!isServerlessRuntime()) {
    const live = getWaQrState(tenantId);
    if (live.status !== "disconnected") return { ...live, isDemo: false };
  }

  const acct = await prisma.integrationAccount.findUnique({
    where: { tenantId_provider: { tenantId, provider: "WHATSAPP" } },
    select: { status: true, configJson: true, lastSyncAt: true },
  });

  if (acct?.status === "DEMO_CONNECTED") {
    let parsed: { phoneNumber?: string; displayName?: string; connectedAt?: string } = {};
    try {
      if (acct.configJson) parsed = JSON.parse(acct.configJson) as typeof parsed;
    } catch {
      /* ignore */
    }
    return {
      status: "connected",
      qrDataUrl: null,
      phoneNumber: parsed.phoneNumber || "919820000000",
      displayName: parsed.displayName || "PropOS Demo WhatsApp",
      lastError: null,
      connectedAt: parsed.connectedAt || acct.lastSyncAt?.toISOString() || new Date().toISOString(),
      isDemo: true,
    };
  }

  if (isServerlessRuntime()) {
    return {
      status: "disconnected",
      qrDataUrl: null,
      phoneNumber: null,
      displayName: null,
      lastError: null,
      connectedAt: null,
      isDemo: true,
    };
  }

  return { ...getWaQrState(tenantId), isDemo: false };
}

export async function generateDemoQrDataUrl(tenantId: string): Promise<string> {
  const qrcodeMod = await import("qrcode");
  return qrcodeMod.default.toDataURL(
    `propos-ai://demo-whatsapp-link?tenant=${encodeURIComponent(tenantId)}&ts=${Date.now()}`,
    { width: 280, margin: 2 },
  );
}

export async function connectWaQr(tenantId: string): Promise<WaQrSnapshot> {
  if (isServerlessRuntime()) {
    const qrDataUrl = await generateDemoQrDataUrl(tenantId);
    return {
      status: "qr",
      qrDataUrl,
      phoneNumber: null,
      displayName: null,
      lastError: null,
      connectedAt: null,
      isDemo: true,
    };
  }
  const session = getOrCreateSession(tenantId);
  if (session.starting || session.status === "connected" || session.status === "qr") {
    return getWaQrState(tenantId);
  }

  if (session.reconnectTimer) {
    clearTimeout(session.reconnectTimer);
    session.reconnectTimer = null;
  }

  session.starting = true;
  session.manualStop = false;
  session.status = "connecting";
  session.lastError = null;
  session.qrDataUrl = null;

  try {
    const baileys = await import("@whiskeysockets/baileys");
    const pinoMod = await import("pino");
    const qrcodeMod = await import("qrcode");
    const pino = pinoMod.default;
    const QRCode = qrcodeMod.default;

    const dir = sessionDir(tenantId);
    await mkdir(dir, { recursive: true });

    const { state, saveCreds } = await baileys.useMultiFileAuthState(dir);
    const versionRes = await baileys.fetchLatestBaileysVersion().catch(() => null);

    const sock = baileys.default({
      auth: state,
      ...(versionRes?.version ? { version: versionRes.version } : {}),
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      browser: ["PropOS AI", "Chrome", "1.0.0"],
    });

    session.socket = sock;

    sock.ev.on("creds.update", () => {
      void saveCreds();
    });

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          session.qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
          session.status = "qr";
          session.lastError = null;
        } catch (err) {
          session.lastError = err instanceof Error ? err.message : "QR generation failed";
        }
      }

      if (connection === "open") {
        const user = sock.user;
        session.status = "connected";
        session.qrDataUrl = null;
        session.lastError = null;
        session.phoneNumber = user?.id ? user.id.split(":")[0]?.split("@")[0] ?? null : null;
        session.displayName = user?.name || user?.notify || null;
        session.connectedAt = new Date().toISOString();

        await upsertIntegrationStatus({
          tenantId,
          provider: "WHATSAPP",
          status: "CONNECTED",
          lastError: null,
          configJson: JSON.stringify({ mode: "qr", phoneNumber: session.phoneNumber }),
          touched: true,
        }).catch(() => undefined);
      }

      if (connection === "close") {
        const code = (
          lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
        )?.output?.statusCode;
        const loggedOut = code === baileys.DisconnectReason.loggedOut;

        session.socket = null;
        session.qrDataUrl = null;

        if (loggedOut) {
          session.status = "disconnected";
          session.phoneNumber = null;
          session.displayName = null;
          session.connectedAt = null;
          session.lastError = "Logged out from WhatsApp on phone. Scan QR to reconnect.";
          await rm(sessionDir(tenantId), { recursive: true, force: true }).catch(() => undefined);
          await upsertIntegrationStatus({
            tenantId,
            provider: "WHATSAPP",
            status: "DISCONNECTED",
            lastError: session.lastError,
          }).catch(() => undefined);
          return;
        }

        if (session.manualStop) {
          session.status = "disconnected";
          return;
        }

        session.status = "connecting";
        session.lastError =
          (lastDisconnect?.error as Error | undefined)?.message || "Connection closed — reconnecting…";
        if (!session.reconnectTimer) {
          session.reconnectTimer = setTimeout(() => {
            session.reconnectTimer = null;
            void connectWaQr(tenantId);
          }, 4000);
        }
      }
    });

    sock.ev.on("messages.upsert", (ev) => {
      if (ev.type !== "notify" && ev.type !== "append") return;
      for (const m of ev.messages) {
        void handleIncomingMessage(session, m, baileys.downloadMediaMessage).catch((err) => {
          console.error("[PropOS WA-QR] message ingest error", err);
        });
      }
    });

    sock.ev.on("messages.update", (updates) => {
      for (const u of updates) {
        const id = u.key?.id;
        const mapped = mapAckStatus(u.update?.status);
        if (!id || !mapped) continue;
        void prisma.whatsAppMessage
          .updateMany({
            where: { tenantId, externalId: `waqr:${id}` },
            data: { status: mapped },
          })
          .catch(() => undefined);
      }
    });
  } catch (err) {
    session.status = "error";
    session.lastError = err instanceof Error ? err.message : "Could not start WhatsApp QR session";
    session.socket = null;
  } finally {
    session.starting = false;
  }

  return getWaQrState(tenantId);
}

export async function disconnectWaQr(tenantId: string, logout = false): Promise<WaQrSnapshot> {
  const session = getOrCreateSession(tenantId);
  session.manualStop = true;
  if (session.reconnectTimer) {
    clearTimeout(session.reconnectTimer);
    session.reconnectTimer = null;
  }

  const sock = session.socket;
  session.socket = null;

  if (sock) {
    try {
      if (logout) await sock.logout();
      else sock.end(undefined);
    } catch {
      // Ignore close errors.
    }
  }

  if (logout) {
    await rm(sessionDir(tenantId), { recursive: true, force: true }).catch(() => undefined);
    session.phoneNumber = null;
    session.displayName = null;
    session.connectedAt = null;
  }

  session.status = "disconnected";
  session.qrDataUrl = null;
  session.lastError = null;

  await upsertIntegrationStatus({
    tenantId,
    provider: "WHATSAPP",
    status: "DISCONNECTED",
    lastError: null,
  }).catch(() => undefined);

  return getWaQrState(tenantId);
}

export async function sendWaQrMessage(input: {
  tenantId: string;
  toPhone: string;
  body?: string | null;
  file?: { bytes: Buffer; mimeType: string; fileName: string; kind: "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" };
}): Promise<{ ok: true; externalId: string | null } | { ok: false; error: string }> {
  const session = getOrCreateSession(input.tenantId);
  if (session.status !== "connected" || !session.socket) {
    return { ok: false, error: "wa_qr_not_connected" };
  }

  const jid = toWhatsAppJid(input.toPhone);
  try {
    let sent: { key?: { id?: string | null } | null } | undefined;
    if (input.file) {
      if (input.file.kind === "IMAGE") {
        sent = await session.socket.sendMessage(jid, {
          image: input.file.bytes,
          caption: input.body || undefined,
          mimetype: input.file.mimeType,
        });
      } else if (input.file.kind === "AUDIO") {
        sent = await session.socket.sendMessage(jid, {
          audio: input.file.bytes,
          mimetype: input.file.mimeType,
          ptt: input.file.mimeType.includes("ogg"),
        });
      } else if (input.file.kind === "VIDEO") {
        sent = await session.socket.sendMessage(jid, {
          video: input.file.bytes,
          caption: input.body || undefined,
          mimetype: input.file.mimeType,
        });
      } else {
        sent = await session.socket.sendMessage(jid, {
          document: input.file.bytes,
          mimetype: input.file.mimeType,
          fileName: input.file.fileName,
          caption: input.body || undefined,
        });
      }
    } else {
      sent = await session.socket.sendMessage(jid, { text: input.body || "" });
    }

    return {
      ok: true,
      externalId: sent?.key?.id ? `waqr:${sent.key.id}` : null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "wa_qr_send_failed",
    };
  }
}
