export const DISPOSITIONS = [
  {
    value: "NOT_CALLED",
    label: "Not called",
    callStatus: "OPEN",
    keepOpen: true,
    stageHint: null,
  },
  {
    value: "NO_ANSWER",
    label: "Ringing — no answer",
    callStatus: "OPEN",
    keepOpen: true,
    stageHint: null,
  },
  {
    value: "BUSY",
    label: "Busy",
    callStatus: "OPEN",
    keepOpen: true,
    stageHint: null,
  },
  {
    value: "SWITCHED_OFF",
    label: "Switched off",
    callStatus: "OPEN",
    keepOpen: true,
    stageHint: null,
  },
  {
    value: "CALLBACK",
    label: "Connected — call back later",
    callStatus: "OPEN",
    keepOpen: true,
    stageHint: "CONTACTED",
  },
  {
    value: "INTERESTED",
    label: "Connected — interested",
    callStatus: "IN_PROGRESS",
    keepOpen: false,
    stageHint: "QUALIFIED",
  },
  {
    value: "POSSIBLE_BUYER",
    label: "Possible buyer",
    callStatus: "IN_PROGRESS",
    keepOpen: false,
    stageHint: "QUALIFIED",
    intentTag: "POSSIBLE_BUYER",
  },
  {
    value: "SITE_VISIT",
    label: "Site visit scheduled",
    callStatus: "DONE",
    keepOpen: false,
    stageHint: "SITE_VISIT",
  },
  {
    value: "BROCHURE_SENT",
    label: "Brochure / cost sheet sent",
    callStatus: "IN_PROGRESS",
    keepOpen: true,
    stageHint: "CONTACTED",
  },
  {
    value: "LANGUAGE_BARRIER",
    label: "Language barrier — reassign",
    callStatus: "OPEN",
    keepOpen: true,
    stageHint: null,
  },
  {
    value: "NOT_INTERESTED",
    label: "Not interested",
    callStatus: "DONE",
    keepOpen: false,
    stageHint: "LOST",
  },
  {
    value: "ALREADY_PURCHASED",
    label: "Already purchased elsewhere",
    callStatus: "DONE",
    keepOpen: false,
    stageHint: "LOST",
  },
  {
    value: "WRONG_NUMBER",
    label: "Wrong / invalid number",
    callStatus: "DONE",
    keepOpen: false,
    stageHint: "LOST",
  },
  {
    value: "DND",
    label: "DND / do not call",
    callStatus: "PARKED",
    keepOpen: false,
    stageHint: "LOST",
  },
] as const;

export type DispositionValue = (typeof DISPOSITIONS)[number]["value"];

export function getDisposition(value: string) {
  return DISPOSITIONS.find((d) => d.value === value);
}
