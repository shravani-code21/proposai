export const ASSET_CATEGORIES = [
  { value: "BROCHURE", label: "Brochure" },
  { value: "FLOOR_PLAN", label: "Floor plan" },
  { value: "PRICE_SHEET", label: "Price sheet" },
  { value: "RERA", label: "RERA pack" },
  { value: "MAP", label: "Location map" },
  { value: "OTHER", label: "Other" },
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number]["value"];

export type ProjectAssetItem = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  visibility: string;
  category: string;
  shareCount: number;
  viewCount: number;
};

export const FAQ_CATEGORIES = [
  { value: "GENERAL", label: "General" },
  { value: "PRICING", label: "Pricing & Payment" },
  { value: "POSSESSION", label: "Possession" },
  { value: "RERA", label: "RERA & Legal" },
  { value: "AMENITIES", label: "Amenities" },
  { value: "LOAN", label: "Home Loan" },
  { value: "OBJECTION", label: "Objections" },
] as const;

export type ProjectFaqItem = {
  id: string;
  question: string;
  answer: string;
  category: string;
};

export type ProjectConfigSummary = {
  unitType: string;
  total: number;
  available: number;
  minArea: number | null;
  maxArea: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  facings: string[];
};

export type ProjectBriefData = {
  id: string;
  name: string;
  projectType: string;
  status: string;
  location: string;
  reraNumber: string | null;
  possessionDate: string | null;
  amenities: string | null;
  highlights: string | null;
  paymentPlan: string | null;
  towers: { id: string; name: string; floors: number | null; unitCount: number }[];
  totalUnits: number;
  availableUnits: number;
  minPrice: number | null;
  maxPrice: number | null;
  configs: ProjectConfigSummary[];
  assets: ProjectAssetItem[];
  faqs: ProjectFaqItem[];
};
