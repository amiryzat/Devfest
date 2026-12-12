import "server-only";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { AnalyzeRequestPayload, MarketCheck, UploadedImagePayload } from "@/types/forensics";
import { normalizeMarket } from "./report";

import { firstSuccess } from "./hedge";

// gemini-2.5-flash is no longer offered to new API keys (Dec 2026). Under event load the full Flash models can take 30s+,
// so we hedge: start Flash, and if it hasn't answered in HEDGE_MS (or errors), race the Lite models. First success wins.
const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash",
  process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];
const HEDGE_MS = Number(process.env.GEMINI_HEDGE_MS) || 9_000;
const DEADLINE_MS = 42_000; // market check (<=15s) + analysis must fit the 60s function limit

const extractedSchema: Schema = {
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
};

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
    extracted: extractedSchema,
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
- Electronics: price far below market, "box lost", single photo, no Settings > Battery Health / IMEI / Activation Lock proof, "Lalamove after full transfer", "today only".
  Authenticity: NEVER call a phone fake, cloned or a "fake iOS/Android" because of its iOS/Android version, wallpaper, widgets, icons or home-screen layout. Used phones commonly run older software, and screenshots/photos compress UI details. Only raise authenticity concerns with concrete physical evidence (wrong camera layout for the model, misspelled system text, Android UI on an "iPhone", wrong port) and phrase it as "verify", not as a verdict.
- Vehicles: no grant/geran, blacklisted/PUSPAKOM issues, deposit before viewing, price far below market.
- Visual: cropped edges hiding damage, stock wallpapers, watermarks from other sites, mismatched lighting, renders, reused photos.
- Screenshots of a listing usually show only the FIRST photo of a carousel: dots / "1 of 8" mean more photos exist. Don't flag "only one photo" then; ask to see the other photos instead.
- Depreciation: phones and gadgets lose value fast. In Malaysia a phone 1 generation old typically resells for roughly 55-70% of its launch price, 2 generations old roughly 40-55%, older less. Always reason from today's date (given below), not from when you were trained: a model you remember as "new" may now be 1-3 years old.

Pricing used items fairly: secondhand prices are normally well below new. Age, scratches, dents, battery wear, older software, no box or a missing charger all justify a lower price; 10-30% under typical used listings is normal, not suspicious. Only treat price as a red flag when it is far below the realistic used market (roughly 35%+ under) or combined with pay-first / urgency tactics. If a "Live market check" is provided below, it comes from Google Search today: use it as your main price evidence and do not contradict it with older memory. Rooms/houses: compare like with like (room type, furnished, utilities included, area).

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

export async function analyzeListing(input: AnalyzeRequestPayload, apiKey: string, market?: MarketCheck | null): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey });

  const text = `Today's date: ${today()}.
Listing to inspect:
Category: ${input.category || "not given (detect it from the screenshot)"}
Asking price: ${input.askingPrice ? `RM ${input.askingPrice}` : "not given"}
Location: ${input.location || "not given"}
Number of photos/screenshots attached: ${input.images.length}
Listing description:
"""
${input.description || "(no description provided)"}
"""
${marketContext(market)}`;

  const parts = [...imageParts(input.images), { text }];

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

const today = () => new Date().toLocaleDateString("en-MY", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

function imageParts(images: UploadedImagePayload[]) {
  // Images are validated by the route first, so parseDataUrl cannot return null here.
  return images.map((img) => ({ inlineData: parseDataUrl(img.dataUrl)! }));
}

function marketContext(m?: MarketCheck | null) {
  if (!m) return "Live market check: not available. Use your own knowledge, state uncertainty, and do not call the price a scam unless it is extremely low.";
  const range = m.lowRM && m.highRM ? `RM${m.lowRM}-RM${m.highRM}` : "range unclear";
  return `Live market check (Google Search, today): ${m.item}: typical current price ${range}; asking price judged "${m.verdict}". ${m.summary}`;
}

/** Fast read of the screenshot so the form fills itself right after paste (before the full inspection). */
export async function extractListing(images: UploadedImagePayload[], apiKey: string): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey });
  const parts = [
    ...imageParts(images),
    {
      text: `Read these Malaysian marketplace / rental listing screenshots. Transcribe: platform, category (phones, laptops, gadgets = "Electronics / Gadgets"; rooms, houses, condos = "Room / Property Rental"; cars, motorbikes = "Vehicles"; anything else = "Other"), asking price in RM as digits only, location as written, and the seller's post text (title + description). Use "" for anything not visible. Do not judge the listing.`,
    },
  ];
  return firstSuccess(
    ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"].map((model) => ({
      name: model,
      run: async (signal: AbortSignal) => {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: { responseMimeType: "application/json", responseSchema: extractedSchema, temperature: 0, abortSignal: signal },
        });
        return JSON.parse((res.text ?? "").trim()) as unknown;
      },
    })),
    6_000,
    20_000,
    (model, err) => console.warn(`[extract] ${model} failed:`, (err as Error)?.message?.slice(0, 160)),
  );
}

const marketSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    item: { type: Type.STRING, description: "Exact item (brand, model, storage/variant) or property (type, area) being sold/rented." },
    usedMarketLowRM: { type: Type.INTEGER, description: "Low end of typical CURRENT secondhand price (or monthly rent) in Malaysia, RM. 0 if unknown." },
    usedMarketHighRM: { type: Type.INTEGER, description: "High end of that range, RM. 0 if unknown." },
    askingPriceRM: { type: Type.INTEGER, description: "Asking price in the listing, RM. 0 if not visible." },
    priceVerdict: { type: Type.STRING, enum: ["below", "fair", "above", "unknown"] },
    summary: { type: Type.STRING, description: "1-2 sentences: what current Malaysian listings show and how this price compares, mentioning that age/condition can justify a lower price." },
  },
  required: ["item", "usedMarketLowRM", "usedMarketHighRM", "askingPriceRM", "priceVerdict", "summary"],
  propertyOrdering: ["item", "usedMarketLowRM", "usedMarketHighRM", "askingPriceRM", "priceVerdict", "summary"],
};

/**
 * Live price comparison: Gemini on Vertex AI with Google Search grounding (billed to the Cloud project; the free
 * Gemini API key has no search quota). Runs only where VERTEX_PROJECT is set (Cloud Run uses its service account).
 * Any failure returns null and the report simply has no market card.
 */
export async function checkMarket(input: AnalyzeRequestPayload): Promise<MarketCheck | null> {
  const project = process.env.VERTEX_PROJECT;
  if (!project) return null;
  const ai = new GoogleGenAI({ vertexai: true, project, location: process.env.VERTEX_LOCATION || "global" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await ai.models.generateContent({
      model: process.env.MARKET_MODEL || "gemini-3.5-flash-lite",
      contents: [
        {
          role: "user",
          parts: [
            ...imageParts(input.images),
            {
              text: `Today's date: ${today()}. Malaysian listing. Category: ${input.category || "detect"}. Asking price: ${input.askingPrice ? `RM ${input.askingPrice}` : "read it from the screenshot"}. Location: ${input.location || "read it from the screenshot"}. Text: """${input.description.slice(0, 1200)}"""

Identify the exact item or property, then use Google Search to find CURRENT secondhand prices (or monthly rents) in Malaysia from sources like Carousell, Mudah, Facebook Marketplace, iBilik, PropertyGuru and trade-in/used-phone shops. For used goods, compare with used listings of similar age and condition, not new retail prices. priceVerdict: "below" only if the asking price is clearly under the typical used range (about 20%+), "above" if clearly over, otherwise "fair"; "unknown" if you could not find reliable prices.`,
            },
          ],
        },
      ],
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: marketSchema,
        temperature: 0.2,
        abortSignal: controller.signal,
      },
    });
    const gm = res.candidates?.[0]?.groundingMetadata;
    const market = normalizeMarket(JSON.parse((res.text ?? "").trim()), gm?.webSearchQueries, gm?.searchEntryPoint?.renderedContent);
    console.log(`[market] ${market ? `${market.item} RM${market.lowRM}-${market.highRM} (${market.verdict})` : "no grounded result"}`);
    return market;
  } catch (err) {
    console.warn("[market] failed:", (err as Error)?.message?.slice(0, 200));
    return null;
  } finally {
    clearTimeout(timer);
  }
}
