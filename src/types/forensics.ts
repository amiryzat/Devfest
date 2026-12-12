export type ListingCategory =
  | "Room / Property Rental"
  | "Electronics / Gadgets"
  | "Vehicles"
  | "Other";

export type RiskLevel = "LOW_RISK" | "CAUTION" | "HIGH_RISK";

export type RedFlagSeverity = "high" | "medium" | "low";

export type RedFlagCategory =
  | "Visual Anomaly"
  | "Pricing"
  | "Payment / Deposit"
  | "Vague Claims";

export type ScriptLanguage = "en" | "ms" | "manglish";

export interface RedFlag {
  severity: RedFlagSeverity;
  category: RedFlagCategory;
  title: string;
  explanation: string;
}

export interface PhotoVsTextCheck {
  claim: string;
  observation: string;
  status: "verified" | "unverified" | "contradiction";
}

export interface VerificationQuestion {
  id: string;
  targetIssue: string;
  en: string;
  ms: string;
  manglish: string;
}

export interface ExtractedListing {
  platform: string;
  category: ListingCategory | "";
  askingPrice: string;
  location: string;
  listingText: string;
}

export type PriceVerdict = "below" | "fair" | "above" | "unknown";

/** Live price comparison from Gemini + Google Search grounding (Vertex AI). */
export interface MarketCheck {
  item: string;
  lowRM: number | null;
  highRM: number | null;
  askingRM: number | null;
  verdict: PriceVerdict;
  summary: string;
  /** What Gemini searched, each linked to Google's own grounding redirect to the results when available. */
  searches: { query: string; url?: string }[];
}

export interface ForensicsReport {
  extracted?: ExtractedListing;
  marketCheck?: MarketCheck;
  trustScore: number;
  riskLevel: RiskLevel;
  verdictHeadline: string;
  summaryForSpeech: string;
  redFlags: RedFlag[];
  photoVsTextCheck: PhotoVsTextCheck[];
  missingProof: string[];
  verificationQuestions: VerificationQuestion[];
  safeChecklist: string[];
  analyzedAt: string;
  demoMode?: boolean;
  demoReason?: string;
}

export interface UploadedImagePayload {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface AnalyzeRequestPayload {
  /** "" = not chosen: detect it from the screenshot. */
  category: ListingCategory | "";
  askingPrice: string;
  location: string;
  description: string;
  images: UploadedImagePayload[];
  presetId?: string;
}
