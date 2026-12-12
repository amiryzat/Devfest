import { NextResponse } from "next/server";
import { analyzeListing, parseDataUrl } from "@/lib/gemini";
import { normalizeReport } from "@/lib/report";
import { FALLBACK_REPORTS } from "@/lib/fallbacks";
import type { AnalyzeRequestPayload, ListingCategory } from "@/types/forensics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CATEGORIES: ListingCategory[] = ["Room / Property Rental", "Electronics / Gadgets", "Vehicles", "Other"];
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"]);
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

function validate(body: unknown): AnalyzeRequestPayload | string {
  if (!body || typeof body !== "object") return "Request body must be JSON.";
  const b = body as Record<string, unknown>;
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  const category = CATEGORIES.includes(b.category as ListingCategory) ? (b.category as ListingCategory) : "Other";
  const images = Array.isArray(b.images) ? b.images : [];
  if (images.length > MAX_IMAGES) return `Please upload at most ${MAX_IMAGES} images.`;

  const cleanImages: AnalyzeRequestPayload["images"] = [];
  for (const img of images) {
    const dataUrl = typeof img?.dataUrl === "string" ? img.dataUrl : "";
    const parsed = parseDataUrl(dataUrl);
    if (!parsed || !ALLOWED_MIME.has(parsed.mimeType))
      return "Unsupported image type. Please use PNG, JPG, WEBP or HEIC screenshots/photos.";
    if (parsed.data.length * 0.75 > MAX_IMAGE_BYTES) return "One of the images is larger than 5 MB.";
    cleanImages.push({ name: s(img.name, 120) || "image", mimeType: parsed.mimeType, dataUrl });
  }

  const description = s(b.description, 5000);
  if (!cleanImages.length && description.length < 15)
    return "Add at least one screenshot/photo or paste the listing description so there is something to inspect.";

  return {
    category,
    askingPrice: s(b.askingPrice, 20).replace(/[^\d.,]/g, ""),
    location: s(b.location, 120),
    description,
    images: cleanImages,
    presetId: s(b.presetId, 60) || undefined,
  };
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "Request body must be valid JSON.");
  }

  const input = validate(body);
  if (typeof input === "string") return fail(400, input);

  // ponytail: fallbacks exist only for the 3 bundled demo cases, so a live demo survives bad wifi or quota.
  const fallback = input.presetId ? FALLBACK_REPORTS[input.presetId] : undefined;
  const serveFallback = (reason: string) =>
    NextResponse.json({ ...fallback, analyzedAt: new Date().toISOString(), demoMode: true, demoReason: reason });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    if (fallback) return serveFallback("Live AI is not configured on this server (GEMINI_API_KEY missing).");
    return fail(503, "The AI service is not configured on this server (GEMINI_API_KEY missing).");
  }

  try {
    const raw = await analyzeListing(input, apiKey);
    return NextResponse.json(normalizeReport(raw));
  } catch (err) {
    const e = err as Error;
    const timedOut = e?.name === "AbortError" || /abort/i.test(e?.message ?? "");
    const badJson = e instanceof SyntaxError || /trustScore/.test(e?.message ?? "");
    console.error("[analyze] failed:", e?.name, e?.message);

    const msg = e?.message ?? "";
    const message = timedOut
      ? "The AI took too long to respond. Please try again."
      : badJson
        ? "The AI returned an unreadable report. Please try again."
        : /API key not valid|PERMISSION_DENIED/i.test(msg)
          ? "The server's Gemini API key was rejected."
          : /RESOURCE_EXHAUSTED|"code":429/i.test(msg)
            ? "The AI is busy (rate limit reached). Please wait a minute and try again."
            : "The AI service is unavailable right now. Please try again in a moment.";
    if (fallback) return serveFallback(message);
    return fail(timedOut ? 504 : 502, message);
  }
}
