import type {
  ExtractedListing,
  ForensicsReport,
  ListingCategory,
  MarketCheck,
  PhotoVsTextCheck,
  RedFlag,
  RedFlagCategory,
  RedFlagSeverity,
  RiskLevel,
  VerificationQuestion,
} from "@/types/forensics";

// Score is the single source of truth: the risk badge can never disagree with the gauge.
export function riskFromScore(score: number): RiskLevel {
  if (score >= 70) return "LOW_RISK";
  if (score >= 40) return "CAUTION";
  return "HIGH_RISK";
}

const SEVERITIES: RedFlagSeverity[] = ["high", "medium", "low"];
const CATEGORIES: RedFlagCategory[] = ["Visual Anomaly", "Pricing", "Payment / Deposit", "Vague Claims"];
const LISTING_CATEGORIES: (ListingCategory | "")[] = ["Room / Property Rental", "Electronics / Gadgets", "Vehicles", "Other"];
const STATUSES: PhotoVsTextCheck["status"][] = ["verified", "unverified", "contradiction"];

const str = (v: unknown, fallback = "") => (typeof v === "string" && v.trim() ? v.trim() : fallback);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const pick = <T extends string>(v: unknown, allowed: T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;

/** Turns whatever the model returned into a report the UI can always render. Throws if there is no usable score. */
export function normalizeReport(raw: unknown): ForensicsReport {
  const r = obj(raw);
  const n = r.trustScore === null || r.trustScore === "" ? NaN : Number(r.trustScore);
  if (!Number.isFinite(n)) throw new Error("Model response has no trustScore");
  const trustScore = Math.round(Math.min(100, Math.max(0, n)));

  const redFlags: RedFlag[] = arr(r.redFlags)
    .map(obj)
    .filter((f) => str(f.title))
    .map((f) => ({
      severity: pick(f.severity, SEVERITIES, "medium"),
      category: pick(f.category, CATEGORIES, "Vague Claims"),
      title: str(f.title),
      explanation: str(f.explanation),
    }))
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));

  const photoVsTextCheck: PhotoVsTextCheck[] = arr(r.photoVsTextCheck)
    .map(obj)
    .filter((c) => str(c.claim))
    .map((c) => ({
      claim: str(c.claim),
      observation: str(c.observation, "Not visible in the photos provided."),
      status: pick(c.status, STATUSES, "unverified"),
    }));

  const verificationQuestions: VerificationQuestion[] = arr(r.verificationQuestions)
    .map(obj)
    .filter((q) => str(q.en))
    .slice(0, 3)
    .map((q, i) => ({
      id: `q${i + 1}`,
      targetIssue: str(q.targetIssue, "Verification"),
      en: str(q.en),
      ms: str(q.ms, str(q.en)),
      manglish: str(q.manglish, str(q.en)),
    }));

  const strings = (v: unknown, max: number) => arr(v).map((s) => str(s)).filter(Boolean).slice(0, max);
  const extracted = normalizeExtracted(r.extracted);
  const hasExtracted = Object.values(extracted).some(Boolean);

  const verdictHeadline = str(r.verdictHeadline, "Review the findings below before you pay.");

  return {
    ...(hasExtracted ? { extracted } : {}),
    trustScore,
    riskLevel: riskFromScore(trustScore),
    verdictHeadline,
    summaryForSpeech: str(r.summaryForSpeech, verdictHeadline),
    redFlags,
    photoVsTextCheck,
    missingProof: strings(r.missingProof, 6),
    verificationQuestions,
    safeChecklist: strings(r.safeChecklist, 5),
    analyzedAt: new Date().toISOString(),
  };
}

export function normalizeExtracted(raw: unknown): ExtractedListing {
  const ex = obj(raw);
  return {
    platform: str(ex.platform),
    category: pick(ex.category, LISTING_CATEGORIES, "" as const),
    askingPrice: str(ex.askingPrice).replace(/[^\d.]/g, ""),
    location: str(ex.location),
    listingText: str(ex.listingText).slice(0, 2000),
  };
}

const VERDICTS: MarketCheck["verdict"][] = ["below", "fair", "above", "unknown"];
const rm = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Market data is only shown if Gemini really searched Google; otherwise it's model memory and we drop it. */
export function normalizeMarket(raw: unknown, searchQueries: unknown, suggestionsHtml: unknown): MarketCheck | null {
  const m = obj(raw);
  const queries = arr(searchQueries).map((q) => str(q)).filter(Boolean).slice(0, 4);
  if (!queries.length) return null;
  let lowRM = rm(m.usedMarketLowRM);
  let highRM = rm(m.usedMarketHighRM);
  if (lowRM && highRM && lowRM > highRM) [lowRM, highRM] = [highRM, lowRM];
  const summary = str(m.summary);
  if (!lowRM && !highRM && !summary) return null;
  // Google's "Search suggestions" widget: keep its official chip links (https Google hosts only).
  const links = new Map<string, string>();
  for (const [, href, label] of str(suggestionsHtml).matchAll(/<a[^>]*class="chip"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const text = label.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
    try {
      const u = new URL(href.replace(/&amp;/g, "&"));
      if (text && u.protocol === "https:" && (u.hostname === "google.com" || u.hostname.endsWith(".google.com"))) links.set(text, u.href);
    } catch {
      /* not a URL: skip */
    }
  }
  return {
    item: str(m.item, "This listing"),
    lowRM,
    highRM,
    askingRM: rm(m.askingPriceRM),
    verdict: pick(m.priceVerdict, VERDICTS, "unknown"),
    summary,
    searches: queries.map((query) => ({ query, ...(links.get(query) ? { url: links.get(query) } : {}) })),
  };
}
