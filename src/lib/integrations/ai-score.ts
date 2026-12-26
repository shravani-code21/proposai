export type LeadScoreInput = {
  source?: string | null;
  budgetMax?: number | null;
  preferredUnit?: string | null;
  notes?: string | null;
  attemptCount?: number;
  lastDisposition?: string | null;
  intentTag?: string | null;
  stage?: string | null;
};

const HOT_SOURCES = new Set([
  "FACEBOOK",
  "META",
  "GOOGLE_ADS",
  "REFERRAL",
  "CHANNEL_PARTNER",
  "WALK_IN",
]);

/** Deterministic lead score (0–100). Used when OPENAI_API_KEY is unset. */
export function scoreLeadHeuristic(input: LeadScoreInput) {
  let score = 35;
  const reasons: string[] = [];

  if (input.source && HOT_SOURCES.has(input.source.toUpperCase())) {
    score += 18;
    reasons.push(`strong source (${input.source})`);
  } else if (input.source) {
    score += 6;
    reasons.push(`source ${input.source}`);
  }

  if (input.budgetMax && input.budgetMax >= 5_000_000) {
    score += 16;
    reasons.push("budget ≥50L");
  } else if (input.budgetMax && input.budgetMax >= 2_500_000) {
    score += 10;
    reasons.push("budget ≥25L");
  }

  if (input.preferredUnit) {
    score += 8;
    reasons.push("unit preference set");
  }

  if (input.intentTag === "POSSIBLE_BUYER") {
    score += 20;
    reasons.push("possible buyer");
  } else if (input.intentTag === "HOT") {
    score += 15;
    reasons.push("hot intent");
  }

  if (input.stage === "SITE_VISIT" || input.stage === "NEGOTIATION") {
    score += 12;
    reasons.push(`stage ${input.stage}`);
  } else if (input.stage === "QUALIFIED" || input.stage === "CONTACTED") {
    score += 6;
  }

  if (input.lastDisposition === "INTERESTED" || input.lastDisposition === "CALLBACK") {
    score += 8;
    reasons.push(`disposition ${input.lastDisposition}`);
  } else if (input.lastDisposition === "NOT_INTERESTED" || input.lastDisposition === "WRONG_NUMBER") {
    score -= 25;
    reasons.push(`cold disposition ${input.lastDisposition}`);
  }

  if ((input.attemptCount ?? 0) >= 5) {
    score -= 8;
    reasons.push("many attempts");
  }

  const notes = (input.notes || "").toLowerCase();
  if (notes.includes("urgent") || notes.includes("ready to book") || notes.includes("site visit")) {
    score += 10;
    reasons.push("intent language in notes");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return {
    score,
    reason: reasons.length ? reasons.join(" · ") : "baseline score",
    provider: process.env.OPENAI_API_KEY ? ("openai+heuristic" as const) : ("heuristic" as const),
  };
}

export type CallAnalysisInput = {
  disposition?: string | null;
  notes?: string | null;
  durationSec?: number | null;
};

export function analyzeCallHeuristic(input: CallAnalysisInput) {
  const notes = (input.notes || "").toLowerCase();
  const disposition = (input.disposition || "").toUpperCase();

  let sentiment = "neutral";
  let intent = "unknown";
  let qualityScore = 55;
  const objections: string[] = [];

  if (["INTERESTED", "SITE_VISIT", "CALLBACK"].includes(disposition)) {
    sentiment = "positive";
    intent = disposition === "SITE_VISIT" ? "visit" : "continue";
    qualityScore += 20;
  } else if (["NOT_INTERESTED", "WRONG_NUMBER", "DND"].includes(disposition)) {
    sentiment = "negative";
    intent = "drop";
    qualityScore -= 15;
  } else if (disposition === "NO_ANSWER") {
    sentiment = "neutral";
    intent = "retry";
    qualityScore -= 5;
  }

  if (notes.includes("price") || notes.includes("budget")) objections.push("price");
  if (notes.includes("location") || notes.includes("far")) objections.push("location");
  if (notes.includes("loan") || notes.includes("finance")) objections.push("finance");

  if ((input.durationSec ?? 0) >= 120) qualityScore += 10;
  if ((input.durationSec ?? 0) > 0 && (input.durationSec ?? 0) < 20) qualityScore -= 10;

  qualityScore = Math.max(0, Math.min(100, qualityScore));

  const nextBestAction =
    intent === "visit"
      ? "Confirm site visit slot and send calendar invite"
      : intent === "continue"
        ? "Schedule follow-up within SLA and send WhatsApp reminder"
        : intent === "retry"
          ? "Retry in next calling window"
          : "Park or recycle lead after manager review";

  const summary = [
    disposition ? `Disposition ${disposition}` : "No disposition",
    input.durationSec != null ? `${input.durationSec}s call` : null,
    objections.length ? `objections: ${objections.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    sentiment,
    intent,
    summary,
    nextBestAction,
    objectionTags: objections.join(",") || null,
    qualityScore,
  };
}
