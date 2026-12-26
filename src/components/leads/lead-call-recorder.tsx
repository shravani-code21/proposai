"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MessageCircle,
  Mic,
  Phone,
  Square,
  Upload,
  Play,
  Info,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

const OUTCOMES = [
  "CONNECTED",
  "INTERESTED",
  "POSSIBLE_BUYER",
  "CALLBACK",
  "SITE_VISIT",
  "BROCHURE_SENT",
  "NO_ANSWER",
  "BUSY",
  "NOT_INTERESTED",
] as const;

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

function formatWaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function LeadCallRecorder({
  leadId,
  phone,
  canDialDirect,
}: {
  leadId: string;
  phone: string;
  canDialDirect: boolean;
}) {
  const router = useRouter();
  const [channel, setChannel] = useState<"NORMAL" | "WHATSAPP" | "EXOTEL">("NORMAL");
  const [direction, setDirection] = useState<"OUTBOUND" | "INBOUND">("OUTBOUND");
  const [outcome, setOutcome] = useState<string>("CONNECTED");
  const [notes, setNotes] = useState("");

  // Live timer & recording state
  const [tracking, setTracking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep timer accurate even if mobile browser suspends JS while on a call.
  useEffect(() => {
    if (!tracking && !recording) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const tick = () => {
      if (startedAtRef.current != null) {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
      }
    };
    tick();
    timerRef.current = setInterval(tick, 1000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [tracking, recording]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [previewUrl]);

  function resetAudio() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setAudioBlob(null);
    setAudioFileName(null);
  }

  function startTimerOnly() {
    setError(null);
    setSavedMsg(null);
    if (!tracking && !recording) {
      startedAtRef.current = Date.now();
      setElapsedSec(0);
    }
    setTracking(true);
  }

  async function startRecording() {
    setError(null);
    setSavedMsg(null);
    resetAudio();

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording isn't available here. Use HTTPS/localhost or upload the audio file.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const ext = finalMime.includes("mp4")
          ? "m4a"
          : finalMime.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          setAudioBlob(blob);
          setAudioFileName(`call-${Date.now()}.${ext}`);
          setPreviewUrl(URL.createObjectURL(blob));
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setRecording(true);
      setTracking(true);
    } catch {
      setError("Microphone permission denied. Allow mic access or upload a recorded audio file.");
    }
  }

  function stopSession() {
    if (startedAtRef.current != null) {
      setElapsedSec(Math.max(1, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    }
    startedAtRef.current = null;

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    setRecording(false);
    setTracking(false);
  }

  function onFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSavedMsg(null);
    resetAudio();
    setAudioBlob(file);
    setAudioFileName(file.name);
    setPreviewUrl(URL.createObjectURL(file));

    // Read duration automatically from uploaded audio when available.
    const probe = document.createElement("audio");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0 && elapsedSec === 0) {
        setElapsedSec(Math.round(probe.duration));
      }
      URL.revokeObjectURL(probe.src);
    };
    probe.src = URL.createObjectURL(file);
    e.target.value = "";
  }

  async function saveCall() {
    if (recording || tracking) {
      stopSession();
      await new Promise((r) => setTimeout(r, 150));
    }

    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const form = new FormData();
      form.set("projectLeadId", leadId);
      form.set("provider", channel);
      form.set("direction", direction);
      form.set("durationSec", String(elapsedSec));
      form.set("outcome", outcome);
      if (notes.trim()) form.set("notes", notes.trim());
      if (audioBlob) {
        form.set("audio", audioBlob, audioFileName || "recording.webm");
      }

      const res = await fetch("/api/calls", {
        method: "POST",
        body: form,
      });

      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Could not save call");
        setSaving(false);
        return;
      }

      setSavedMsg(
        audioBlob
          ? "Call & recording saved to timeline."
          : "Call & duration logged to timeline.",
      );
      setElapsedSec(0);
      setNotes("");
      resetAudio();
      router.refresh();
    } catch {
      setError("Network error while saving call.");
    } finally {
      setSaving(false);
    }
  }

  async function triggerExotelOrDial() {
    setError(null);
    setChannel("NORMAL");
    startTimerOnly();

    const res = await fetch("/api/telephony/click-to-call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectLeadId: leadId }),
    }).catch(() => null);

    if (res?.ok) {
      const data = (await res.json().catch(() => null)) as {
        mode?: string;
        telUrl?: string;
      } | null;
      if (data?.mode === "exotel") {
        setChannel("EXOTEL");
        setSavedMsg("Exotel call initiated — recording & duration sync automatically.");
        router.refresh();
        return;
      }
      if (data?.telUrl) {
        window.location.href = data.telUrl;
        return;
      }
    }

    if (canDialDirect) {
      window.location.href = `tel:${phone}`;
    }
  }

  function openWhatsAppCall() {
    setError(null);
    setChannel("WHATSAPP");
    startTimerOnly();
    const waUrl = `https://wa.me/${formatWaPhone(phone)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      {/* Channel + direction toggles */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setChannel("NORMAL")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
            channel === "NORMAL"
              ? "border-accent bg-accent-soft text-accent-ink"
              : "border-border bg-surface text-muted hover:text-ink",
          )}
        >
          <Phone className="h-3.5 w-3.5" />
          Normal call
        </button>
        <button
          type="button"
          onClick={() => setChannel("WHATSAPP")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
            channel === "WHATSAPP"
              ? "border-success/40 bg-success-bg text-success"
              : "border-border bg-surface text-muted hover:text-ink",
          )}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp call
        </button>
        <div className="ml-auto w-32">
          <Select
            value={direction}
            onChange={(e) => setDirection(e.target.value as "OUTBOUND" | "INBOUND")}
            className="h-8 text-xs"
          >
            <option value="OUTBOUND">Outbound</option>
            <option value="INBOUND">Inbound</option>
          </Select>
        </div>
      </div>

      {/* Timer + recording status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "h-2.5 w-2.5 rounded-full",
              recording
                ? "animate-pulse bg-danger"
                : tracking
                  ? "animate-pulse bg-accent"
                  : "bg-border-strong",
            )}
          />
          <div>
            <p className="font-mono text-lg font-semibold tabular-nums text-ink">
              {formatDuration(elapsedSec)}
            </p>
            <p className="text-[11px] text-muted">
              {recording
                ? "Recording microphone…"
                : tracking
                  ? "Tracking call duration (keeps running while you call)"
                  : audioBlob
                    ? "Recording attached — ready to save"
                    : "Ready to record or dial"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!recording && !tracking ? (
            <Button type="button" variant="accent" size="sm" onClick={startRecording}>
              <Mic className="mr-1.5 h-3.5 w-3.5" />
              Start recording
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={stopSession}>
              <Square className="mr-1.5 h-3 w-3 fill-current" />
              Stop
            </Button>
          )}
        </div>
      </div>

      {/* Quick dial buttons (auto-start call timer) */}
      {canDialDirect ? (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button type="button" variant="outline" size="sm" onClick={triggerExotelOrDial}>
            <Phone className="mr-1.5 h-3.5 w-3.5 text-accent" />
            Call &amp; track
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={openWhatsAppCall}>
            <MessageCircle className="mr-1.5 h-3.5 w-3.5 text-success" />
            WhatsApp &amp; track
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="col-span-2 sm:col-span-1"
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            Upload audio
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.webm,.aac"
            className="hidden"
            onChange={onFilePicked}
          />
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={triggerExotelOrDial}>
            <Phone className="mr-1.5 h-3.5 w-3.5 text-accent" />
            Call via Exotel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            Upload audio
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.webm,.aac"
            className="hidden"
            onChange={onFilePicked}
          />
        </div>
      )}

      {/* Preview recorded or uploaded audio */}
      {previewUrl ? (
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
              <Play className="h-3 w-3 text-accent" />
              {audioFileName ?? "Recorded audio"}
            </span>
            <button
              type="button"
              onClick={resetAudio}
              className="text-xs text-muted hover:text-danger"
            >
              Remove
            </button>
          </div>
          <audio src={previewUrl} controls preload="metadata" className="h-9 w-full" />
        </div>
      ) : null}

      {/* Outcome + notes */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">Outcome</span>
          <Select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
            {OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {o.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">Notes (optional)</span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Quick call summary…"
            className="h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-ink placeholder:text-muted-2 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)] sm:h-10 sm:text-sm"
          />
        </label>
      </div>

      {/* Honest PWA mobile limitation hint */}
      <p className="flex items-start gap-2 rounded-lg bg-bg px-3 py-2 text-[11px] leading-relaxed text-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
        <span>
          Mobile browsers pause mic access during SIM &amp; personal WhatsApp app calls.
          For automatic 2-way recording on mobile, add <strong>Exotel</strong> &amp;{" "}
          <strong>WhatsApp Business Calling API</strong> keys in <code>.env</code> — or use{" "}
          <strong>Upload audio</strong> to attach a phone recording anytime.
        </span>
      </p>

      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {savedMsg ? (
        <p className="flex items-center gap-1.5 text-xs text-success">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {savedMsg}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button
          type="button"
          variant="accent"
          size="md"
          disabled={saving}
          onClick={saveCall}
          className="w-full sm:w-auto sm:h-9 sm:px-3.5 sm:text-xs"
        >
          {saving ? "Saving…" : audioBlob ? "Save call & recording" : "Save call log"}
        </Button>
      </div>
    </div>
  );
}
