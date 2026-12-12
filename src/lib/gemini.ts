import "server-only";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { AnalyzeRequestPayload } from "@/types/forensics";

import { firstSuccess } from "./hedge";

// gemini-2.5-flash is no longer offered to new API keys (Dec 2026). Under event load the full Flash models can take 30s+,
// so we hedge: start Flash, and if it hasn't answered in HEDGE_MS (or errors), race the Lite models. First success wins.
const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash",
  process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];
const HEDGE_MS = Number(process.env.GEMINI_HEDGE_MS) || 9_000;
const DEADLINE_MS = 50_000;

const REPORT_FIELDS = [
  "extracted",
  "trustScore",
  "riskLevel",
  "verdictHeadline",
  "summaryForSpeech",
  "redFlags",
  "photoVsTextCheck",
  "missingProof",
  "verificationQuestions",
  "safeChecklist",
];

const responseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    extracted: {
      type: Type.OBJECT,
      description: "What you READ from the screenshots (and typed fields). Fill this first, before judging.",
      properties: {
        platform: { type: Type.STRING, description: "e.g. Facebook Marketplace, Facebook group, Carousell, Mudah, iBilik, WhatsApp, Unknown" },
        category: { type: Type.STRING, enum: ["Room / Property Rental", "Electronics / Gadgets", "Vehicles", "Other"] },
        askingPrice: { type: Type.STRING, description: "Price in RM as digits only, e.g. 650. Empty string if not visible." },
        location: { type: Type.STRING, description: "Area/building/city as written. Empty string if not visible." },
        listingText: { type: Type.STRING, description: "The seller's post text transcribed from the screenshot (max ~1200 characters). Empty if none." },
      },
      required: ["platform", "category", "askingPrice", "location", "listingText"],
      propertyOrdering: ["platform", "category", "askingPrice", "location", "listingText"],
    },
    trustScore: { type: Type.INTEGER, description: "0-100. >=70 low risk, 40-69 caution, <40 high risk." },
    riskLevel: { type: Type.STRING, enum: ["LOW_RISK", "CAUTION", "HIGH_RISK"] },
    verdictHeadline: { type: Type.STRING, description: "One punchy sentence with the main finding." },
    summaryForSpeech: {
      type: Type.STRING,
      description: "2-3 plain sentences to be read aloud to a stressed or low-vision user. No symbols or emoji.",
    },
    redFlags: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING, enum: ["high", "medium", "low"] },
          category: { type: Type.STRING, enum: ["Visual Anomaly", "Pricing", "Payment / Deposit", "Vague Claims"] },
          title: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ["severity", "category", "title", "explanation"],
        propertyOrdering: ["severity", "category", "title", "explanation"],
      },
    },
    photoVsTextCheck: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          claim: { type: Type.STRING, description: "What the listing text claims." },
          observation: { type: Type.STRING, description: "What the photos actually show, or conveniently omit." },
          status: { type: Type.STRING, enum: ["verified", "unverified", "contradiction"] },
        },
        required: ["claim", "observation", "status"],
        propertyOrdering: ["claim", "observation", "status"],
      },
    },
    missingProof: { type: Type.ARRAY, items: { type: Type.STRING } },
    verificationQuestions: {
      type: Type.ARRAY,
      description: "Exactly 3 questions, each written in 3 language variants.",
      items: {
        type: Type.OBJECT,
        properties: {
          targetIssue: { type: Type.STRING, description: "2-4 words: which red flag this question tests." },
          en: { type: Type.STRING },
          ms: { type: Type.STRING },
          manglish: { type: Type.STRING },
        },
        required: ["targetIssue", "en", "ms", "manglish"],
        propertyOrdering: ["targetIssue", "en", "ms", "manglish"],
      },
    },
    safeChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: REPORT_FIELDS,
  propertyOrdering: REPORT_FIELDS,
};

const SYSTEM_INSTRUCTION = `You are ListingShield, a consumer-protection forensic analyst for secondhand marketplaces and room rentals in Malaysia (Carousell, Facebook Marketplace, Mudah, iBilik, Telegram groups), with deep knowledge of Penang.

Step 1 - READ: transcribe what the screenshots show into "extracted" (platform, category, price in RM, location, the seller's post text). Users often upload only a screenshot of a Facebook/Carousell post and type nothing; the typed fields below then say "not given" and you must rely on what you read. If a typed value contradicts the screenshot, flag it.

Step 2 - JUDGE: inspect the listing photos AND text together. Be specific: quote the listing, point at what is (or is not) in the photos. Never invent details that are not in the inputs.

Known Malaysian scam patterns to check:
- Rentals: "booking fee"/"viewing deposit" before seeing keys, owner "overseas"/"outstation", price far below area market, showroom/stock/render photos, portal watermarks, no unit number, WhatsApp-only, urgency ("many people asking").
  Rough Penang room market: Bayan Lepas/Queensbay master room with bathroom RM700-1,200; medium room RM450-700; George Town room RM400-900; USM/Gelugor room RM350-650.
  These ranges are rough guidance, not verified data. For other areas (e.g. Klang Valley) use your general knowledge and say how confident you are; never call a price a scam on price alone.
- Electronics: price far below market (used iPhone 15 Pro 256GB in Malaysia ~RM3,500-4,300), "box lost", single photo, no Settings > Battery Health / IMEI / Activation Lock proof, "Lalamove after full transfer", "today only".
- Vehicles: no grant/geran, blacklisted/PUSPAKOM issues, deposit before viewing, price far below market.
- Visual: cropped edges hiding damage, stock wallpapers, watermarks from other sites, mismatched lighting, renders, reused photos.

Scoring (be calibrated, not paranoid): a well-documented listing with receipt/box, realistic price and COD-with-testing deserves 75-95 with few or zero flags. Pay-before-viewing deposits or stolen photos push below 40. riskLevel must match trustScore: >=70 LOW_RISK, 40-69 CAUTION, <40 HIGH_RISK.

Output rules:
- redFlags: 0-6 items, most important first. Use low severity for minor notes on legit listings.
- photoVsTextCheck: 2-5 rows comparing claims vs photo evidence.
- missingProof: 2-5 specific angles/documents/videos the buyer has not seen yet.
- verificationQuestions: exactly 3, each targeting a specific flaw found above. Polite, friendly, non-accusatory, ready to paste into WhatsApp/Carousell chat. Ask for proof that is hard to fake (e.g. short video with today's date written on paper, Settings screenshot showing IMEI, video call viewing). Provide en (natural English), ms (natural Bahasa Melayu), manglish (casual Malaysian chat style with lah/ah/boss/can ah, still polite).
- safeChecklist: 4-5 actionable steps specific to this listing and category. Mention Semak Mule (semakmule.rmp.gov.my) for checking bank accounts when money transfer is involved.
- If no photos were provided, say so and rely on the text.`;

export function parseDataUrl(dataUrl: string) {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  return m ? { mimeType: m[1].toLowerCase(), data: m[2] } : null;
}

export async function analyzeListing(input: AnalyzeRequestPayload, apiKey: string): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey });

  const text = `Listing to inspect:
Category: ${input.category}
Asking price: ${input.askingPrice ? `RM ${input.askingPrice}` : "not given"}
Location: ${input.location || "not given"}
Number of photos/screenshots attached: ${input.images.length}
Listing description:
"""
${input.description || "(no description provided)"}
"""`;

  // Images are validated by the route before we get here, so parseDataUrl cannot return null.
  const parts = [...input.images.map((img) => ({ inlineData: parseDataUrl(img.dataUrl)! })), { text }];

  return firstSuccess(
    MODELS.map((model) => ({
      name: model,
      run: async (signal: AbortSignal) => {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema,
            temperature: 0.3,
            abortSignal: signal,
          },
        });
        const raw = (res.text ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
        const parsed = JSON.parse(raw);
        console.log(`[analyze] answered by ${model}`);
        return parsed as unknown;
      },
    })),
    HEDGE_MS,
    DEADLINE_MS,
    (model, err) => console.warn(`[analyze] ${model} failed:`, (err as Error)?.message?.slice(0, 200)),
  );
}
