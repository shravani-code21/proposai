import type { DispositionValue } from "@/lib/dispositions";
import type {
  ProjectBriefData,
  ProjectConfigSummary,
  ProjectFaqItem,
} from "@/lib/project-brief-types";

export type VoiceProjectContext = Pick<
  ProjectBriefData,
  | "id"
  | "name"
  | "location"
  | "reraNumber"
  | "possessionDate"
  | "paymentPlan"
  | "amenities"
  | "highlights"
  | "configs"
  | "faqs"
> & {
  minPrice?: number | null;
  maxPrice?: number | null;
  availableUnits?: number;
};

export type VoiceLeadContext = {
  contactName: string;
  stage: string;
  preferredUnit?: string | null;
  budgetMax?: number | null;
  notes?: string | null;
};

export type VoiceTurn = {
  role: "agent" | "buyer";
  text: string;
};

export type VoiceIntent =
  | "SITE_VISIT"
  | "PRICE_OBJECTION"
  | "POSSESSION_RERA"
  | "LOCATION_AMENITIES"
  | "LOAN_EMI"
  | "CONFIG_INQUIRY"
  | "CALLBACK"
  | "NOT_INTERESTED"
  | "GENERAL";

export type BantProfile = {
  budget: string | null;
  bhk: string | null;
  timeline: string | null;
  visitInterest: "Confirmed" | "High" | "Medium" | "Low";
};

export type AiVoiceTurnResult = {
  reply: string;
  intent: VoiceIntent;
  intentLabel: string;
  bant: BantProfile;
  recommendedDisposition: DispositionValue;
  suggestedFollowUp: { key: "2h" | "tomorrow" | "2d" | "none"; label: string };
  aiScore: number;
  intentTag: string;
  sentiment: "positive" | "neutral" | "negative";
  matchedFaq: { question: string; answer: string } | null;
  keyPoints: string[];
  provider: "built-in" | "gemini+built-in" | "openai+built-in";
};

const INTENT_LABELS: Record<VoiceIntent, string> = {
  SITE_VISIT: "Site Visit / Brochure Request",
  PRICE_OBJECTION: "Price / Discount Objection",
  POSSESSION_RERA: "Possession & RERA Inquiry",
  LOCATION_AMENITIES: "Location & Amenities Query",
  LOAN_EMI: "Home Loan & EMI Query",
  CONFIG_INQUIRY: "Configuration & Availability",
  CALLBACK: "Callback Requested",
  NOT_INTERESTED: "Not Interested / DND",
  GENERAL: "General Inquiry",
};

const FAQ_CATEGORY_FOR_INTENT: Record<VoiceIntent, string[]> = {
  SITE_VISIT: ["GENERAL"],
  PRICE_OBJECTION: ["PRICING", "OBJECTION"],
  POSSESSION_RERA: ["POSSESSION", "RERA"],
  LOCATION_AMENITIES: ["AMENITIES", "GENERAL"],
  LOAN_EMI: ["LOAN", "PRICING"],
  CONFIG_INQUIRY: ["GENERAL", "PRICING"],
  CALLBACK: ["GENERAL"],
  NOT_INTERESTED: ["OBJECTION"],
  GENERAL: ["GENERAL"],
};

export function formatInrShort(amount: number | null | undefined): string | null {
  if (!amount || amount <= 0) return null;
  if (amount >= 10_000_000) {
    const cr = Math.round((amount / 10_000_000) * 100) / 100;
    return `₹${cr} Cr`;
  }
  const lakhs = Math.round((amount / 100_000) * 10) / 10;
  return `₹${lakhs}L`;
}

function formatSpokenPrice(amount: number | null | undefined): string | null {
  if (!amount || amount <= 0) return null;
  if (amount >= 10_000_000) {
    const cr = Math.round((amount / 10_000_000) * 100) / 100;
    return `${cr} crore`;
  }
  const lakhs = Math.round((amount / 100_000) * 10) / 10;
  return `${lakhs} lakhs`;
}

function spokenPriceRange(minP: number | null | undefined, maxP: number | null | undefined): string | null {
  const minStr = formatSpokenPrice(minP);
  const maxStr = formatSpokenPrice(maxP);
  if (!minStr && !maxStr) return null;
  if (minStr && maxStr && minStr !== maxStr) return `${minStr} to ${maxStr}`;
  return minStr || maxStr;
}

function firstName(fullName: string): string {
  const part = fullName.trim().split(/\s+/)[0];
  return part || "there";
}

function detectIntent(utterance: string): VoiceIntent {
  const q = utterance.toLowerCase();

  if (
    /\b(not interested|stop calling|don'?t call|do not call|dnd|wrong number|already bought|already purchased|no need|remove my number)\b/.test(
      q,
    )
  ) {
    return "NOT_INTERESTED";
  }

  if (
    /\b(visit|site visit|come see|sample flat|show flat|saturday|sunday|weekend|book visit|schedule a visit|drop by)\b/.test(
      q,
    )
  ) {
    return "SITE_VISIT";
  }

  if (
    /\b(call back|callback|call me|busy|in a meeting|driving|later|tomorrow|evening|after \d+)\b/.test(
      q,
    ) &&
    !/\b(visit|tomorrow.*visit|come tomorrow)\b/.test(q)
  ) {
    return "CALLBACK";
  }

  if (
    /\b(expensive|costly|too high|high price|budget|discount|offer|negotiable|less|cheaper|rate|per sq|pricing|price|cost)\b/.test(
      q,
    )
  ) {
    return "PRICE_OBJECTION";
  }

  if (
    /\b(possession|handover|ready|completion|delay|rera|legal|oc|cc|approved|registration|when will it be ready)\b/.test(
      q,
    )
  ) {
    return "POSSESSION_RERA";
  }

  if (
    /\b(loan|emi|bank|sbi|hdfc|icici|axis|interest|down payment|finance|financing|mortgage)\b/.test(
      q,
    )
  ) {
    return "LOAN_EMI";
  }

  if (
    /\b(location|distance|metro|school|hospital|highway|road|connectivity|amenities|club|gym|pool|park|parking|security|garden)\b/.test(
      q,
    )
  ) {
    return "LOCATION_AMENITIES";
  }

  if (
    /\b(1\s*bhk|2\s*bhk|3\s*bhk|4\s*bhk|bhk|villa|plot|penthouse|duplex|carpet|area|sqft|sq\.?\s*ft|facing|floor|available|availability|unit|flat|config|brochure)\b/.test(
      q,
    )
  ) {
    return "CONFIG_INQUIRY";
  }

  return "GENERAL";
}

function extractBant(
  history: VoiceTurn[],
  userMessage: string,
  lead: VoiceLeadContext,
  intent: VoiceIntent,
): BantProfile {
  const combined = [...history.map((h) => h.text), userMessage].join(" ");
  const lower = combined.toLowerCase();

  let budget: string | null = formatInrShort(lead.budgetMax);
  const crMatch = combined.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)\b/i);
  const lMatch = combined.match(/(\d+(?:\.\d+)?)\s*(?:l|lac|lacs|lakh|lakhs)\b/i);
  if (crMatch) {
    budget = `₹${crMatch[1]} Cr`;
  } else if (lMatch) {
    budget = `₹${lMatch[1]}L`;
  }

  let bhk: string | null = lead.preferredUnit?.trim() || null;
  const bhkMatch = combined.match(/\b([1-5])\s*bhk\b/i);
  if (bhkMatch) {
    bhk = `${bhkMatch[1]} BHK`;
  } else if (/\bvilla\b/i.test(lower)) {
    bhk = "Villa";
  } else if (/\bplot\b/i.test(lower)) {
    bhk = "Plot";
  }

  let timeline: string | null = null;
  if (/\b(immediate|urgent|this month|right away|ready to move|asap)\b/.test(lower)) {
    timeline = "Immediate";
  } else if (/\b(3 months|6 months|this quarter|soon|next few months)\b/.test(lower)) {
    timeline = "3–6 months";
  } else if (/\b(next year|1 year|12 months|202\d)\b/.test(lower)) {
    timeline = "Within 1 year";
  } else if (/\b(just looking|exploring|investment|checking)\b/.test(lower)) {
    timeline = "Exploring";
  }

  let visitInterest: BantProfile["visitInterest"] = "Medium";
  if (intent === "SITE_VISIT" || /\b(book.*visit|come.*saturday|come.*sunday|visit tomorrow)\b/.test(lower)) {
    visitInterest = "Confirmed";
  } else if (intent === "NOT_INTERESTED") {
    visitInterest = "Low";
  } else if (
    intent === "PRICE_OBJECTION" ||
    intent === "LOAN_EMI" ||
    intent === "POSSESSION_RERA" ||
    intent === "CONFIG_INQUIRY"
  ) {
    visitInterest = "High";
  }

  return { budget, bhk, timeline, visitInterest };
}

function findBestFaq(
  faqs: ProjectFaqItem[],
  userMessage: string,
  intent: VoiceIntent,
): ProjectFaqItem | null {
  if (!faqs.length) return null;

  const tokens = userMessage
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const preferredCategories = FAQ_CATEGORY_FOR_INTENT[intent] ?? [];
  let best: ProjectFaqItem | null = null;
  let bestScore = 0;

  for (const faq of faqs) {
    const haystack = `${faq.question} ${faq.answer}`.toLowerCase();
    let score = preferredCategories.includes(faq.category) ? 2 : 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = faq;
    }
  }

  return bestScore >= 3 ? best : null;
}

function pickRelevantConfig(
  configs: ProjectConfigSummary[],
  bhk: string | null,
): ProjectConfigSummary | null {
  if (!configs.length) return null;
  if (bhk) {
    const normalized = bhk.toLowerCase().replace(/\s+/g, "");
    const found = configs.find((c) =>
      c.unitType.toLowerCase().replace(/\s+/g, "").includes(normalized),
    );
    if (found) return found;
  }
  return configs.find((c) => c.available > 0) ?? configs[0];
}

function trimSnippet(text: string | null | undefined, maxLen = 140): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function buildGroundedReply(
  intent: VoiceIntent,
  project: VoiceProjectContext,
  lead: VoiceLeadContext,
  bant: BantProfile,
  matchedFaq: ProjectFaqItem | null,
  userMessage: string,
  turnCount = 0,
): string {
  const name = firstName(lead.contactName);
  const config = pickRelevantConfig(project.configs, bant.bhk);
  const spokenRange = config
    ? spokenPriceRange(config.minPrice, config.maxPrice)
    : spokenPriceRange(project.minPrice, project.maxPrice);
  const faqAnswer = matchedFaq ? trimSnippet(matchedFaq.answer, 140) : null;
  const variant = turnCount % 2;

  switch (intent) {
    case "NOT_INTERESTED": {
      if (/\b(already bought|purchased)\b/i.test(userMessage)) {
        return `Oh, congrats on the new home, ${name}! Really happy for you. I'll update our notes right away so we don't bother you again. Take care!`;
      }
      return `Totally fair, ${name}, I completely understand. I'll take you off our calling list right now so you won't get any more follow-ups. Have a great day ahead!`;
    }

    case "CALLBACK": {
      return variant === 0
        ? `Sure thing, ${name}, I won't take your time right now. I'll drop the ${project.name} brochure on WhatsApp so you can check it whenever you're free. Would tomorrow around 11 AM work for a quick two-minute chat?`
        : `No problem at all, ${name}! Let me send the quick details on WhatsApp for now. Can I give you a quick ring tomorrow morning around 11?`;
    }

    case "SITE_VISIT": {
      const loc = project.location ? ` over at ${project.location}` : "";
      return variant === 0
        ? `Awesome, ${name}! Our sample flat at ${project.name}${loc} is ready and looking great. Should I lock in tomorrow at 11 AM for you, or is this weekend easier?`
        : `Love that, ${name}! You'll get a much better feel for the space once you see the sample flat${loc}. Does Saturday morning work, or would you prefer tomorrow around 11?`;
    }

    case "PRICE_OBJECTION": {
      if (faqAnswer) {
        return `Totally hear you on the budget, ${name}. ${faqAnswer}${project.paymentPlan ? ` Plus with ${trimSnippet(project.paymentPlan, 75)}, it's much easier on cash flow.` : ""} How about we sit down on a quick visit and look at the exact all-in numbers together?`;
      }
      const valuePoint = spokenRange
        ? `${config?.unitType ?? "homes"} starting around ${spokenRange}`
        : `solid value for ${project.location || "this area"}`;
      return `Honestly ${name}, I get where you're coming from. At ${project.name}, we've got ${valuePoint}, and the payment milestones are pretty flexible. Once you see the actual carpet area in person, it usually makes a lot more sense—want to drop by for 15 minutes this week?`;
    }

    case "POSSESSION_RERA": {
      if (faqAnswer) {
        return `Oh, good question, ${name}. ${faqAnswer} Want me to send the RERA details over on WhatsApp right now?`;
      }
      const reraText = project.reraNumber
        ? `it's fully RERA registered under ${project.reraNumber}`
        : "it's fully RERA compliant";
      const possText = project.possessionDate
        ? `and we're on track for handover around ${project.possessionDate}`
        : "and construction is moving right on schedule";
      return `Yeah, definitely good to check that, ${name}—${reraText}, ${possText}. I can WhatsApp you the RERA details right now if you'd like, or we could set up a quick site walkthrough?`;
    }

    case "LOAN_EMI": {
      if (faqAnswer) {
        return `Yeah, financing is super smooth here, ${name}. ${faqAnswer} Should I send a rough EMI breakup for the ${bant.bhk ?? "unit"} on WhatsApp?`;
      }
      return `We've got tie-ups with SBI, HDFC, and ICICI, ${name}, so approvals and rates are pretty straightforward. Want me to put together a quick EMI estimate and show you the sample flat this week?`;
    }

    case "LOCATION_AMENITIES": {
      if (faqAnswer) {
        return `Sure, ${name}! ${faqAnswer} Honestly, seeing the neighborhood in person helps a lot—free to swing by this weekend?`;
      }
      const loc = project.location || "a super well-connected pocket";
      const amenities = trimSnippet(project.amenities, 95) || "a clubhouse, landscaped greens, and 24/7 security";
      return `So ${project.name} is right in ${loc}, ${name}, and you get ${amenities}. Pictures don't really do the surroundings justice—would tomorrow or Saturday work for a quick visit?`;
    }

    case "CONFIG_INQUIRY": {
      if (config) {
        const area =
          config.minArea && config.maxArea && config.minArea !== config.maxArea
            ? `around ${config.minArea} to ${config.maxArea} square feet`
            : config.minArea
              ? `around ${config.minArea} square feet`
              : "";
        const price = spokenRange ? `ranging from ${spokenRange}` : "";
        return `Right now we've got ${config.available} ${config.unitType} units open at ${project.name}${area ? `, ${area}` : ""}${price ? `, ${price}` : ""}, ${name}. Want me to WhatsApp you the floor plan and maybe block a quick visit?`;
      }
      return `At ${project.name}, we've got a few nice layouts${spokenRange ? ` starting around ${spokenRange}` : ""}, ${name}. Are you leaning more toward a 2 BHK or a 3 BHK?`;
    }

    case "GENERAL":
    default: {
      if (faqAnswer) {
        return `Got it, ${name}. ${faqAnswer} Would you like to swing by ${project.name} sometime this week to check it out?`;
      }
      const highlight =
        trimSnippet(project.highlights, 85) ||
        (project.location ? `our homes in ${project.location}` : "our new residences");
      return `Hey ${name}, this is a quick call from ${project.name} about ${highlight}${spokenRange ? `, starting around ${spokenRange}` : ""}. Are you actively looking to buy right now, or just exploring options?`;
    }
  }
}

function recommendOutcome(
  intent: VoiceIntent,
  userMessage: string,
  bant: BantProfile,
  lead: VoiceLeadContext,
): {
  recommendedDisposition: DispositionValue;
  suggestedFollowUp: { key: "2h" | "tomorrow" | "2d" | "none"; label: string };
  aiScore: number;
  intentTag: string;
  sentiment: "positive" | "neutral" | "negative";
} {
  const q = userMessage.toLowerCase();

  switch (intent) {
    case "SITE_VISIT":
      return {
        recommendedDisposition: "SITE_VISIT",
        suggestedFollowUp: { key: "tomorrow", label: "Tomorrow 11am" },
        aiScore: 90,
        intentTag: "SITE_VISIT",
        sentiment: "positive",
      };
    case "NOT_INTERESTED": {
      if (/\b(dnd|stop calling|don'?t call|do not call)\b/.test(q)) {
        return {
          recommendedDisposition: "DND",
          suggestedFollowUp: { key: "none", label: "No follow-up" },
          aiScore: 10,
          intentTag: "DND",
          sentiment: "negative",
        };
      }
      if (/\b(already bought|already purchased)\b/.test(q)) {
        return {
          recommendedDisposition: "ALREADY_PURCHASED",
          suggestedFollowUp: { key: "none", label: "No follow-up" },
          aiScore: 15,
          intentTag: "COLD",
          sentiment: "neutral",
        };
      }
      return {
        recommendedDisposition: "NOT_INTERESTED",
        suggestedFollowUp: { key: "none", label: "No follow-up" },
        aiScore: 15,
        intentTag: "COLD",
        sentiment: "negative",
      };
    }
    case "CALLBACK":
      return {
        recommendedDisposition: "CALLBACK",
        suggestedFollowUp: { key: "tomorrow", label: "Tomorrow 11am" },
        aiScore: 58,
        intentTag: "CALLBACK",
        sentiment: "neutral",
      };
    case "PRICE_OBJECTION":
    case "LOAN_EMI":
      return {
        recommendedDisposition: "POSSIBLE_BUYER",
        suggestedFollowUp: { key: "2h", label: "In 2 hours" },
        aiScore: bant.budget ? 76 : 70,
        intentTag: "POSSIBLE_BUYER",
        sentiment: "neutral",
      };
    case "POSSESSION_RERA":
    case "LOCATION_AMENITIES":
    case "CONFIG_INQUIRY":
      return {
        recommendedDisposition: /\bbrochure\b/.test(q) ? "BROCHURE_SENT" : "INTERESTED",
        suggestedFollowUp: { key: "2d", label: "In 2 days" },
        aiScore: bant.bhk || lead.preferredUnit ? 78 : 72,
        intentTag: "HOT",
        sentiment: "positive",
      };
    case "GENERAL":
    default:
      return {
        recommendedDisposition: "INTERESTED",
        suggestedFollowUp: { key: "2h", label: "In 2 hours" },
        aiScore: 65,
        intentTag: "WARM",
        sentiment: "neutral",
      };
  }
}

function buildLlmSystemPrompt(params: {
  project: VoiceProjectContext;
  lead: VoiceLeadContext;
  intent: VoiceIntent;
  matchedFaq: ProjectFaqItem | null;
}): string {
  const configSummary = params.project.configs
    .slice(0, 4)
    .map(
      (c) =>
        `${c.unitType}: ${c.available}/${c.total} avail, ${formatInrShort(c.minPrice) ?? "N/A"}-${formatInrShort(c.maxPrice) ?? "N/A"}`,
    )
    .join("; ");

  return [
    `You are a friendly, natural-sounding Indian real-estate advisor on a live phone call for ${params.project.name} (${params.project.location}).`,
    `Speak like a real human—use contractions (I'm, we've, that's), warm acknowledgments (Got it, Totally fair, Good question), and 1-2 short spoken sentences ending with a casual question.`,
    `Never use bullet points, markdown, or currency symbols—say "47 lakhs" or "1.2 crore" naturally. Understand English, Hindi, and Hinglish naturally and reply in clear conversational English (or light Hinglish if the buyer uses Hinglish).`,
    `Lead: ${params.lead.contactName}, Stage: ${params.lead.stage}, Preferred: ${params.lead.preferredUnit ?? "Any"}, BudgetMax: ${formatSpokenPrice(params.lead.budgetMax) ?? "N/A"}.`,
    `Project: RERA=${params.project.reraNumber ?? "N/A"}, Possession=${params.project.possessionDate ?? "N/A"}, PaymentPlan=${params.project.paymentPlan ?? "N/A"}, Configs=[${configSummary}].`,
    params.matchedFaq
      ? `Relevant FAQ: Q: ${params.matchedFaq.question} A: ${params.matchedFaq.answer}`
      : "",
    `Detected Intent: ${params.intent}. Never invent facts not in the project context.`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function tryGeminiReply(params: {
  project: VoiceProjectContext;
  lead: VoiceLeadContext;
  history: VoiceTurn[];
  userMessage: string;
  intent: VoiceIntent;
  matchedFaq: ProjectFaqItem | null;
}): Promise<string | null> {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) return null;

  try {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const systemPrompt = buildLlmSystemPrompt(params);
    const contents = [
      ...params.history.slice(-6).map((t) => ({
        role: t.role === "agent" ? "model" : "user",
        parts: [{ text: t.text }],
      })),
      { role: "user", parts: [{ text: params.userMessage }] },
    ];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.5, maxOutputTokens: 180 },
        }),
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}

async function tryLlmReply(params: {
  project: VoiceProjectContext;
  lead: VoiceLeadContext;
  history: VoiceTurn[];
  userMessage: string;
  intent: VoiceIntent;
  matchedFaq: ProjectFaqItem | null;
  fallbackReply: string;
}): Promise<{ reply: string; provider: "built-in" | "gemini+built-in" | "openai+built-in" }> {
  const geminiText = await tryGeminiReply(params);
  if (geminiText) return { reply: geminiText, provider: "gemini+built-in" };

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return { reply: params.fallbackReply, provider: "built-in" };

  try {
    const systemPrompt = buildLlmSystemPrompt(params);

    const messages = [
      { role: "system", content: systemPrompt },
      ...params.history.slice(-6).map((t) => ({
        role: t.role === "agent" ? ("assistant" as const) : ("user" as const),
        content: t.text,
      })),
      { role: "user", content: params.userMessage },
    ];

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages,
        temperature: 0.4,
        max_tokens: 180,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return { reply: params.fallbackReply, provider: "built-in" };
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) return { reply: params.fallbackReply, provider: "built-in" };
    return { reply: content, provider: "openai+built-in" };
  } catch {
    return { reply: params.fallbackReply, provider: "built-in" };
  }
}

export async function generateAiVoiceTurn(params: {
  project: VoiceProjectContext;
  lead: VoiceLeadContext;
  history: VoiceTurn[];
  userMessage: string;
}): Promise<AiVoiceTurnResult> {
  const userMessage = params.userMessage.trim();
  const intent = detectIntent(userMessage);
  const bant = extractBant(params.history, userMessage, params.lead, intent);
  const matchedFaq = findBestFaq(params.project.faqs, userMessage, intent);

  const fallbackReply = buildGroundedReply(
    intent,
    params.project,
    params.lead,
    bant,
    matchedFaq,
    userMessage,
    params.history.length,
  );

  const { reply, provider } = await tryLlmReply({
    project: params.project,
    lead: params.lead,
    history: params.history,
    userMessage,
    intent,
    matchedFaq,
    fallbackReply,
  });

  const outcome = recommendOutcome(intent, userMessage, bant, params.lead);
  const keyPoints = [
    INTENT_LABELS[intent],
    bant.budget ? `Budget: ${bant.budget}` : null,
    bant.bhk ? `Unit: ${bant.bhk}` : null,
    bant.timeline ? `Timeline: ${bant.timeline}` : null,
    matchedFaq ? `FAQ: ${matchedFaq.question}` : null,
  ].filter((v): v is string => Boolean(v));

  return {
    reply,
    intent,
    intentLabel: INTENT_LABELS[intent],
    bant,
    recommendedDisposition: outcome.recommendedDisposition,
    suggestedFollowUp: outcome.suggestedFollowUp,
    aiScore: outcome.aiScore,
    intentTag: outcome.intentTag,
    sentiment: outcome.sentiment,
    matchedFaq: matchedFaq
      ? { question: matchedFaq.question, answer: matchedFaq.answer }
      : null,
    keyPoints,
    provider,
  };
}
