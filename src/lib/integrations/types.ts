export const INTEGRATION_PROVIDERS = [
  "EMAIL",
  "META",
  "PORTAL_99ACRES",
  "PORTAL_MAGICBRICKS",
  "EXOTEL",
  "WHATSAPP",
  "STORAGE",
  "CALENDAR",
  "PUSH",
  "AI",
] as const;

export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

export type IntegrationLiveStatus = "connected" | "partial" | "needs_keys" | "ready_local";

export type IntegrationCatalogItem = {
  provider: IntegrationProvider;
  name: string;
  category: string;
  detail: string;
  setup: string;
  status: IntegrationLiveStatus;
  hint?: string;
};
