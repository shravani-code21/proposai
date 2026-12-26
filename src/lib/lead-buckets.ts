export type LeadBucket = "ACTIVE_LEADS" | "FOLLOW_UP" | "WASTE";

export const WASTE_DISPOSITIONS = new Set([
  "NOT_INTERESTED",
  "ALREADY_PURCHASED",
  "WRONG_NUMBER",
  "DND",
]);

export const FOLLOW_UP_DISPOSITIONS = new Set([
  "NO_ANSWER",
  "BUSY",
  "SWITCHED_OFF",
  "CALLBACK",
  "BROCHURE_SENT",
  "LANGUAGE_BARRIER",
]);

export const RETRY_DISPOSITIONS = new Set([
  "NO_ANSWER",
  "BUSY",
  "SWITCHED_OFF",
]);

export const POSITIVE_STAGES = new Set([
  "QUALIFIED",
  "SITE_VISIT",
  "NEGOTIATION",
  "TOKEN",
  "BOOKED",
]);

export const POSITIVE_DISPOSITIONS = new Set([
  "INTERESTED",
  "POSSIBLE_BUYER",
  "SITE_VISIT",
]);

export type LeadBucketInput = {
  stage: string;
  callStatus: string | null;
  lastDisposition: string | null;
  nextFollowUpAt: Date | string | null;
};

/**
 * Single source of truth separating daily call outcomes into clean sheets:
 * - WASTE: Not interested, wrong number, DND, already purchased, LOST/PARKED
 * - FOLLOW_UP: Ringing/no answer, busy, switched off, callback, or scheduled follow-up
 * - ACTIVE_LEADS: Interested, possible buyer, qualified, site visit, negotiation, booked, new
 */
export function classifyLeadBucket(lead: LeadBucketInput): LeadBucket {
  const disp = (lead.lastDisposition ?? "").toUpperCase();
  const stage = (lead.stage ?? "").toUpperCase();
  const callStatus = (lead.callStatus ?? "").toUpperCase();

  if (stage === "LOST" || callStatus === "PARKED" || WASTE_DISPOSITIONS.has(disp)) {
    return "WASTE";
  }

  // Interested / qualified buyers stay in Active Leads unless explicitly waiting on a callback.
  if (POSITIVE_DISPOSITIONS.has(disp) && !lead.nextFollowUpAt) {
    return "ACTIVE_LEADS";
  }

  if (POSITIVE_STAGES.has(stage) && !lead.nextFollowUpAt) {
    return "ACTIVE_LEADS";
  }

  if (lead.nextFollowUpAt || FOLLOW_UP_DISPOSITIONS.has(disp)) {
    return "FOLLOW_UP";
  }

  return "ACTIVE_LEADS";
}

export function isRetryDisposition(disposition: string | null | undefined): boolean {
  return RETRY_DISPOSITIONS.has((disposition ?? "").toUpperCase());
}

export function bucketLabel(bucket: LeadBucket): string {
  switch (bucket) {
    case "ACTIVE_LEADS":
      return "Leads";
    case "FOLLOW_UP":
      return "Follow-ups";
    case "WASTE":
      return "Waste / Bad";
  }
}
