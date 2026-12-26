"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  Mic,
  MicOff,
  PhoneCall,
  RotateCcw,
  Send,
  Sparkles,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/patterns/status-badge";
import { DISPOSITIONS, type DispositionValue } from "@/lib/dispositions";
import type { BantProfile, VoiceIntent } from "@/lib/ai-voice-agent";
import { cn } from "@/lib/utils";

export type AiCallerProject = {
  id: string;
  name: string;
  city: string | null;
};

export type AiCallerLead = {
  id: string;
  projectId: string;
  projectName: string;
  contactName: string;
  phone: string;
  stage: string;
  preferredUnit: string | null;
  budgetMax: number | null;
  lastDisposition: string | null;
  aiScore: number | null;
  notes: string | null;
};

type TranscriptItem = {
  id: string;
  role: "agent" | "buyer";
  text: string;
  intentLabel?: string;
  timestamp: string;
};

type SpeechRecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

const QUICK_SCENARIOS = [
  { label: "Buyer: Price is too high", utterance: "The price is too high for my budget." },
  { label: "Buyer: When is possession?", utterance: "When is possession and is RERA approved?" },
  {
    label: "Buyer: Send brochure & book visit",
    utterance: "Please send the brochure and book a site visit for this weekend.",
  },
  { label: "Buyer: Call me tomorrow", utterance: "I am busy right now, please call me tomorrow." },
];

function computeFollowUpIso(key: string): string | null {
  if (key === "none") return null;
  if (key === "2h") return new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  if (key === "2d") return new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0);
  return d.toISOString();
}

function defaultVisitIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0);
  return d.toISOString();
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AiCallerClient({
  projects,
  leads,
  initialLeadId,
  initialProjectId,
  canMutate,
}: {
  projects: AiCallerProject[];
  leads: AiCallerLead[];
  initialLeadId: string | null;
  initialProjectId: string | null;
  canMutate: boolean;
}) {
  const router = useRouter();
  const initialLead =
    (initialLeadId ? leads.find((l) => l.id === initialLeadId) : null) ?? leads[0] ?? null;

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialLead?.projectId ?? initialProjectId ?? projects[0]?.id ?? "",
  );
  const [selectedLeadId, setSelectedLeadId] = useState<string>(initialLead?.id ?? "");

  const filteredLeads = useMemo(() => {
    if (!selectedProjectId) return leads;
    const matching = leads.filter((l) => l.projectId === selectedProjectId);
    return matching.length > 0 ? matching : leads;
  }, [leads, selectedProjectId]);

  const activeLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? filteredLeads[0] ?? null,
    [filteredLeads, leads, selectedLeadId],
  );

  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingCall, setSavingCall] = useState(false);
  const [bookingVisit, setBookingVisit] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const speechSupported = useSyncExternalStore(
    () => () => {},
    () => {
      const win = window as unknown as {
        SpeechRecognition?: unknown;
        webkitSpeechRecognition?: unknown;
      };
      return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
    },
    () => true,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [vapiPhone, setVapiPhone] = useState("");
  const [vapiCalling, setVapiCalling] = useState(false);

  async function triggerVapiCall(useCustomPhone: boolean) {
    setVapiCalling(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const payload =
        useCustomPhone && vapiPhone.trim()
          ? {
              phone: vapiPhone.trim(),
              projectId: selectedProjectId || activeLead?.projectId,
              name: "Test Call",
            }
          : activeLead
            ? { projectLeadId: activeLead.id }
            : null;
      if (!payload) {
        setErrorMessage("Select a lead or enter a phone number.");
        return;
      }
      const res = await fetch("/api/ai/outbound-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        callId?: string;
        status?: string;
      };
      if (!res.ok) {
        setErrorMessage(data.error ?? "Could not start Vapi AI call.");
        return;
      }
      setStatusMessage(
        `Vapi AI call ${data.status ?? "queued"}${data.callId ? ` (ID: ${data.callId})` : ""}! Your phone should ring shortly.`,
      );
    } catch {
      setErrorMessage("Network error while starting Vapi AI call.");
    } finally {
      setVapiCalling(false);
    }
  }

  const [intent, setIntent] = useState<VoiceIntent>("GENERAL");
  const [intentLabel, setIntentLabel] = useState("Ready to start");
  const [bant, setBant] = useState<BantProfile>({
    budget: null,
    bhk: activeLead?.preferredUnit ?? null,
    timeline: null,
    visitInterest: "Medium",
  });
  const [recommendedDisposition, setRecommendedDisposition] =
    useState<DispositionValue>("INTERESTED");
  const [followUpKey, setFollowUpKey] = useState<"2h" | "tomorrow" | "2d" | "none">("tomorrow");
  const [aiScore, setAiScore] = useState<number>(activeLead?.aiScore ?? 65);
  const [intentTag, setIntentTag] = useState<string>("WARM");
  const [sentiment, setSentiment] = useState<"positive" | "neutral" | "negative">("neutral");
  const [matchedFaq, setMatchedFaq] = useState<{ question: string; answer: string } | null>(null);
  const [keyPoints, setKeyPoints] = useState<string[]>([]);
  const [provider, setProvider] = useState<"built-in" | "gemini+built-in" | "openai+built-in">("built-in");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  useEffect(() => {
    if (transcript.length === 0) return;
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [transcript.length]);

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  function pickNaturalVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    if (!voices.length) return null;
    const score = (v: SpeechSynthesisVoice) => {
      let s = 0;
      const n = v.name.toLowerCase();
      if (n.includes("natural") || n.includes("neural") || n.includes("online")) s += 50;
      if (n.includes("google")) s += 35;
      if (n.includes("neerja") || n.includes("prabhat") || n.includes("aria") || n.includes("jenny")) s += 30;
      if (n.includes("samantha") || n.includes("rishi") || n.includes("karen")) s += 20;
      if (v.lang === "en-IN") s += 25;
      else if (v.lang.startsWith("en-")) s += 10;
      else s -= 20;
      return s;
    };
    return [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
  }

  function formatForSpeech(raw: string): string {
    return raw
      .replace(/₹\s*(\d+(?:\.\d+)?)\s*Cr\b/gi, "$1 crore")
      .replace(/₹\s*(\d+(?:\.\d+)?)\s*L\b/gi, "$1 lakhs")
      .replace(/₹/g, "rupees ")
      .replace(/\bsq\.?\s*ft\.?/gi, "square feet")
      .replace(/[—–]/g, ", ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function speakText(text: string) {
    if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = formatForSpeech(text);
    const clauses = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parts = clauses.length ? clauses : [cleaned];
    const voice = pickNaturalVoice(window.speechSynthesis.getVoices());

    parts.forEach((part, idx) => {
      const utterance = new SpeechSynthesisUtterance(part);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || "en-IN";
      utterance.rate = 0.98;
      utterance.pitch = 1.03;
      if (idx === 0) {
        utterance.onstart = () => setSpeaking(true);
      }
      if (idx === parts.length - 1) {
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
      }
      window.speechSynthesis.speak(utterance);
    });
  }

  function resetSession(nextLead?: AiCallerLead | null) {
    stopSpeaking();
    recognitionRef.current?.stop();
    setListening(false);
    setTranscript([]);
    setInputText("");
    setInterimText("");
    setCallSeconds(0);
    setStatusMessage(null);
    setErrorMessage(null);
    setIntent("GENERAL");
    setIntentLabel("Ready to start");
    setBant({
      budget: null,
      bhk: nextLead?.preferredUnit ?? null,
      timeline: null,
      visitInterest: "Medium",
    });
    setRecommendedDisposition("INTERESTED");
    setFollowUpKey("tomorrow");
    setAiScore(nextLead?.aiScore ?? 65);
    setIntentTag("WARM");
    setSentiment("neutral");
    setMatchedFaq(null);
    setKeyPoints([]);
  }

  function handleProjectChange(projectId: string) {
    setSelectedProjectId(projectId);
    const firstForProject = leads.find((l) => l.projectId === projectId) ?? leads[0] ?? null;
    setSelectedLeadId(firstForProject?.id ?? "");
    resetSession(firstForProject);
  }

  function handleLeadChange(leadId: string) {
    setSelectedLeadId(leadId);
    const found = leads.find((l) => l.id === leadId) ?? null;
    if (found && found.projectId !== selectedProjectId) {
      setSelectedProjectId(found.projectId);
    }
    resetSession(found);
  }

  async function sendUtterance(rawMessage: string) {
    const text = rawMessage.trim();
    if (!text || !activeLead || busy) return;

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setInputText("");
    setInterimText("");

    const buyerTurn: TranscriptItem = {
      id: `buyer-${Date.now()}`,
      role: "buyer",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const nextHistory = [...transcript, buyerTurn];
    setTranscript(nextHistory);

    try {
      const res = await fetch("/api/ai/voice-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "turn",
          leadId: activeLead.id,
          projectId: selectedProjectId || activeLead.projectId,
          userMessage: text,
          history: transcript.map((t) => ({ role: t.role, text: t.text })),
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        reply?: string;
        intent?: VoiceIntent;
        intentLabel?: string;
        bant?: BantProfile;
        recommendedDisposition?: DispositionValue;
        suggestedFollowUp?: { key: "2h" | "tomorrow" | "2d" | "none"; label: string };
        aiScore?: number;
        intentTag?: string;
        sentiment?: "positive" | "neutral" | "negative";
        matchedFaq?: { question: string; answer: string } | null;
        keyPoints?: string[];
        provider?: "built-in" | "gemini+built-in" | "openai+built-in";
      } | null;

      if (!res.ok || !data?.reply) {
        setErrorMessage(data?.error ?? "Could not generate AI response");
        return;
      }

      const agentTurn: TranscriptItem = {
        id: `agent-${Date.now() + 1}`,
        role: "agent",
        text: data.reply,
        intentLabel: data.intentLabel,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setTranscript([...nextHistory, agentTurn]);
      if (data.intent) setIntent(data.intent);
      if (data.intentLabel) setIntentLabel(data.intentLabel);
      if (data.bant) setBant(data.bant);
      if (data.recommendedDisposition) setRecommendedDisposition(data.recommendedDisposition);
      if (data.suggestedFollowUp) setFollowUpKey(data.suggestedFollowUp.key);
      if (typeof data.aiScore === "number") setAiScore(data.aiScore);
      if (data.intentTag) setIntentTag(data.intentTag);
      if (data.sentiment) setSentiment(data.sentiment);
      setMatchedFaq(data.matchedFaq ?? null);
      setKeyPoints(data.keyPoints ?? []);
      if (data.provider) setProvider(data.provider);

      speakText(data.reply);
    } catch {
      setErrorMessage("Network error while contacting AI Voice Assistant");
    } finally {
      setBusy(false);
    }
  }

  function toggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMessage("Speech recognition is not supported in this browser. Type or use scenario chips.");
      return;
    }

    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let finalText = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      setInterimText(interim);
      if (finalText.trim()) {
        setInterimText("");
        void sendUtterance(finalText.trim());
      }
    };

    rec.onerror = (event) => {
      setListening(false);
      if (event.error && event.error !== "aborted" && event.error !== "no-speech") {
        setErrorMessage(`Mic error: ${event.error}`);
      }
    };

    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setErrorMessage(null);
    setListening(true);
    rec.start();
  }

  async function handleCompleteAndSave() {
    if (!activeLead || !canMutate) return;
    setSavingCall(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const summaryText =
      transcript.length > 0
        ? transcript
            .map((t) => `${t.role === "agent" ? "AI" : "Buyer"}: ${t.text}`)
            .join("\n")
        : `AI Voice session prepared for ${activeLead.contactName} (${intentLabel}).`;

    try {
      const res = await fetch("/api/ai/voice-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete",
          leadId: activeLead.id,
          disposition: recommendedDisposition,
          summary: summaryText,
          durationSec: callSeconds || Math.max(15, transcript.length * 12),
          sentiment,
          intent,
          nextAction: `Follow up (${followUpKey}) — ${intentLabel}`,
          keyPoints,
          aiScore,
          intentTag,
          nextFollowUpAt: computeFollowUpIso(followUpKey),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        disposition?: string;
        stage?: string;
      } | null;
      if (!res.ok) {
        setErrorMessage(data?.error ?? "Could not save AI call log");
        return;
      }
      setStatusMessage(
        `Saved AI call log (${data?.disposition ?? recommendedDisposition}) and updated lead stage to ${data?.stage ?? activeLead.stage}.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Network error while saving call log");
    } finally {
      setSavingCall(false);
    }
  }

  async function handleBookSiteVisit() {
    if (!activeLead || !canMutate) return;
    setBookingVisit(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/site-visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectLeadId: activeLead.id,
          scheduledAt: defaultVisitIso(),
          note: `Booked via AI Voice Assistant (${bant.bhk ?? activeLead.preferredUnit ?? "General"})`,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setErrorMessage(data?.error ?? "Could not book site visit");
        return;
      }
      setRecommendedDisposition("SITE_VISIT");
      setStatusMessage("Site visit scheduled for tomorrow 11:00 AM.");
      router.refresh();
    } catch {
      setErrorMessage("Network error while scheduling site visit");
    } finally {
      setBookingVisit(false);
    }
  }

  if (leads.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-8 text-center">
        <Bot className="mx-auto h-10 w-10 text-muted" />
        <h2 className="mt-3 text-base font-semibold text-ink">No leads available</h2>
        <p className="mt-1 text-sm text-muted">
          Assign or create a lead first to launch an AI Voice Assistant call.
        </p>
        <Link
          href="/leads"
          className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
        >
          Go to Leads
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Selector & Voice Controls Bar */}
      <div className="grid gap-4 rounded-2xl border border-border bg-surface p-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted">Project</label>
          <Select
            value={selectedProjectId}
            onChange={(e) => handleProjectChange(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.city ? ` (${p.city})` : ""}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted">Lead</label>
          <Select
            value={activeLead?.id ?? ""}
            onChange={(e) => handleLeadChange(e.target.value)}
          >
            {filteredLeads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.contactName} · {l.phone} ({l.stage})
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={listening ? "danger" : "primary"}
            onClick={toggleMic}
            disabled={!activeLead || !speechSupported}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {listening ? "Stop Mic" : "Speak (Mic)"}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (voiceEnabled) stopSpeaking();
              setVoiceEnabled((v) => !v);
            }}
          >
            {voiceEnabled ? (
              <Volume2 className="h-4 w-4 text-accent" />
            ) : (
              <VolumeX className="h-4 w-4 text-muted" />
            )}
            {voiceEnabled ? "Voice On" : "Voice Muted"}
          </Button>

          {speaking ? (
            <Button type="button" variant="outline" onClick={stopSpeaking}>
              Stop Speaking
            </Button>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            onClick={() => resetSession(activeLead)}
            title="Reset transcript"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </Button>
        </div>
      </div>

      {!speechSupported ? (
        <div className="rounded-xl border border-warning/30 bg-warning-bg px-4 py-2.5 text-xs text-warning">
          Browser Web Speech API microphone is unavailable here — you can still type buyer responses or click the quick scenario chips below.
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-xl border border-danger/30 bg-danger-bg px-4 py-2.5 text-sm text-danger">
          {errorMessage}
        </div>
      ) : null}

      {statusMessage ? (
        <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success-bg px-4 py-2.5 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left: Live Transcript + Quick Scenarios + Input */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                <PhoneCall className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">
                  {activeLead ? activeLead.contactName : "Select a lead"}
                </p>
                <p className="text-xs text-muted">
                  {activeLead
                    ? `${activeLead.projectName} · ${activeLead.phone}`
                    : "No active lead"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span className="rounded-full bg-bg px-2.5 py-1 font-medium text-ink">
                {formatDuration(callSeconds)}
              </span>
              <span className="rounded-full border border-border px-2.5 py-1">
                {provider === "gemini+built-in"
                  ? "Gemini AI + Real Estate Brain"
                  : provider === "openai+built-in"
                    ? "OpenAI + Built-in AI"
                    : "Built-in Real Estate AI"}
              </span>
            </div>
          </div>

          {/* Quick Objection / Scenario Chips */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-bg/50 px-5 py-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
              Quick scenarios:
            </span>
            {QUICK_SCENARIOS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={busy || !activeLead}
                onClick={() => void sendUtterance(chip.utterance)}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:bg-accent-soft hover:text-accent-ink disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Live Transcript */}
          <div className="min-h-[340px] max-h-[460px] flex-1 space-y-3 overflow-y-auto p-5">
            {transcript.length === 0 ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
                <Sparkles className="h-8 w-8 text-accent" />
                <p className="mt-3 text-sm font-medium text-ink">
                  Start speaking or pick a buyer scenario above
                </p>
                <p className="mt-1 max-w-md text-xs text-muted">
                  The AI Voice Assistant grounds every reply in {activeLead?.projectName ?? "your project"} FAQs, pricing, RERA, and unit availability.
                </p>
              </div>
            ) : (
              transcript.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "flex gap-3",
                    item.role === "buyer" ? "justify-end" : "justify-start",
                  )}
                >
                  {item.role === "agent" ? (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-white">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                  ) : null}
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                      item.role === "buyer"
                        ? "bg-accent text-white"
                        : "border border-border bg-bg text-ink",
                    )}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[11px] opacity-75">
                      <span>{item.role === "agent" ? "AI Voice Agent" : "Buyer"}</span>
                      <span>·</span>
                      <span>{item.timestamp}</span>
                      {item.intentLabel ? (
                        <span className="rounded bg-surface/80 px-1.5 py-0.5 text-[10px] font-medium text-ink">
                          {item.intentLabel}
                        </span>
                      ) : null}
                    </div>
                    <p>{item.text}</p>
                  </div>
                  {item.role === "buyer" ? (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-ink">
                      <User className="h-3.5 w-3.5" />
                    </div>
                  ) : null}
                </div>
              ))
            )}
            {interimText ? (
              <div className="flex justify-end">
                <div className="max-w-[75%] rounded-2xl border border-dashed border-accent/50 bg-accent-soft/40 px-4 py-2 text-xs italic text-ink">
                  Listening: {interimText}…
                </div>
              </div>
            ) : null}
            <div ref={transcriptEndRef} />
          </div>

          {/* Text Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendUtterance(inputText);
            }}
            className="flex items-center gap-2 border-t border-border p-4"
          >
            <Input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type buyer response or objection…"
              disabled={busy || !activeLead}
            />
            <Button type="submit" disabled={busy || !inputText.trim() || !activeLead}>
              <Send className="h-4 w-4" />
              {busy ? "Thinking…" : "Send"}
            </Button>
          </form>
        </section>

        {/* Right: Live BANT, Intent & 1-Click Actions */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">AI Auto-Call (Vapi)</h2>
              <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
                Real Phone
              </span>
            </div>
            <p className="text-xs text-muted">
              Have the AI dial the buyer&apos;s phone directly using Vapi and talk using this project&apos;s brief &amp; FAQs.
            </p>
            {activeLead ? (
              <Button
                type="button"
                variant="accent"
                className="w-full"
                disabled={vapiCalling}
                onClick={() => void triggerVapiCall(false)}
              >
                <PhoneCall className="h-4 w-4" />
                {vapiCalling ? "Dialing…" : `AI Call ${activeLead.contactName}`}
              </Button>
            ) : null}
            <div className="flex gap-2 border-t border-border pt-3">
              <Input
                value={vapiPhone}
                onChange={(e) => setVapiPhone(e.target.value)}
                placeholder="Test number (e.g. 7757045582)"
                className="h-9 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={vapiCalling || vapiPhone.trim().length < 8}
                onClick={() => void triggerVapiCall(true)}
              >
                Test
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Live BANT & Intent</h2>
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-ink">
                AI Score: {aiScore}/100
              </span>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <dt className="text-xs text-muted">Detected Intent</dt>
                <dd className="text-right text-xs font-semibold text-ink">{intentLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <dt className="text-xs text-muted">Budget</dt>
                <dd className="text-xs font-medium text-ink">{bant.budget ?? "Not captured"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <dt className="text-xs text-muted">BHK / Config</dt>
                <dd className="text-xs font-medium text-ink">{bant.bhk ?? "Not captured"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <dt className="text-xs text-muted">Timeline</dt>
                <dd className="text-xs font-medium text-ink">{bant.timeline ?? "Not captured"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <dt className="text-xs text-muted">Visit Interest</dt>
                <dd>
                  <StatusBadge
                    status={
                      bant.visitInterest === "Confirmed"
                        ? "SITE_VISIT"
                        : bant.visitInterest === "High"
                          ? "INTERESTED"
                          : "OPEN"
                    }
                  />
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-xs text-muted">Recommended Disposition</dt>
                <dd>
                  <Select
                    value={recommendedDisposition}
                    onChange={(e) =>
                      setRecommendedDisposition(e.target.value as DispositionValue)
                    }
                  >
                    {DISPOSITIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
                </dd>
              </div>
            </dl>

            {matchedFaq ? (
              <div className="mt-4 rounded-xl border border-border bg-bg p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Grounded FAQ
                </p>
                <p className="mt-1 text-xs font-medium text-ink">{matchedFaq.question}</p>
                <p className="mt-1 line-clamp-3 text-xs text-muted">{matchedFaq.answer}</p>
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-ink">1-Click Actions</h2>
            <div className="mt-3 flex flex-col gap-2.5">
              <Button
                type="button"
                onClick={() => void handleCompleteAndSave()}
                disabled={!canMutate || !activeLead || savingCall}
                className="w-full justify-center"
              >
                <CheckCircle2 className="h-4 w-4" />
                {savingCall ? "Saving Call Log…" : "Complete & Save Call Log"}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => void handleBookSiteVisit()}
                disabled={!canMutate || !activeLead || bookingVisit}
                className="w-full justify-center"
              >
                <CalendarPlus className="h-4 w-4 text-accent" />
                {bookingVisit ? "Booking Site Visit…" : "Book Site Visit"}
              </Button>

              {activeLead ? (
                <Link
                  href={`/leads/${activeLead.id}`}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-bg"
                >
                  <ExternalLink className="h-4 w-4 text-muted" />
                  Open Lead
                </Link>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
