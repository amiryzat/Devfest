import { parseDataUrl } from "./gemini";
import type { AnalyzeRequestPayload, ListingCategory, UploadedImagePayload } from "@/types/forensics";

const CATEGORIES: ListingCategory[] = ["Room / Property Rental", "Electronics / Gadgets", "Vehicles", "Other"];
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"]);
export const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Returns clean images or an error message for the user. */
export function validateImages(raw: unknown): UploadedImagePayload[] | string {
  const images = Array.isArray(raw) ? raw : [];
  if (images.length > MAX_IMAGES) return `Please upload at most ${MAX_IMAGES} images.`;
  const clean: UploadedImagePayload[] = [];
  for (const img of images) {
    const dataUrl = typeof img?.dataUrl === "string" ? img.dataUrl : "";
    const parsed = parseDataUrl(dataUrl);
    if (!parsed || !ALLOWED_MIME.has(parsed.mimeType))
      return "Unsupported image type. Please use PNG, JPG, WEBP or HEIC screenshots/photos.";
    if (parsed.data.length * 0.75 > MAX_IMAGE_BYTES) return "One of the images is larger than 5 MB.";
    clean.push({ name: s(img.name, 120) || "image", mimeType: parsed.mimeType, dataUrl });
  }
  return clean;
}

export function validateAnalyze(body: unknown): AnalyzeRequestPayload | string {
  if (!body || typeof body !== "object") return "Request body must be JSON.";
  const b = body as Record<string, unknown>;
  const images = validateImages(b.images);
  if (typeof images === "string") return images;

  const description = s(b.description, 5000);
  if (!images.length && description.length < 15)
    return "Add at least one screenshot/photo or paste the listing description so there is something to inspect.";

  return {
    // "" (Auto-detect) or anything unknown means: let Gemini read the category from the screenshot.
    category: CATEGORIES.includes(b.category as ListingCategory) ? (b.category as ListingCategory) : "",
    askingPrice: s(b.askingPrice, 20).replace(/[^\d.,]/g, ""),
    location: s(b.location, 120),
    description,
    images,
    presetId: s(b.presetId, 60) || undefined,
  };
}
