import { NextResponse } from "next/server";
import { extractListing } from "@/lib/gemini";
import { normalizeExtracted } from "@/lib/report";
import { validateImages } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Reads a listing screenshot (platform, category, price, location, text) so the form fills itself on paste. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "Request body must be valid JSON.");
  }
  const images = validateImages((body as { images?: unknown } | null)?.images);
  if (typeof images === "string") return fail(400, images);
  if (!images.length) return fail(400, "Add a screenshot to read.");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fail(503, "The AI service is not configured on this server.");

  try {
    return NextResponse.json({ extracted: normalizeExtracted(await extractListing(images, apiKey)) });
  } catch (err) {
    console.error("[extract] failed:", (err as Error)?.message?.slice(0, 200));
    return fail(502, "Couldn't read the screenshot automatically. You can still inspect it or fill the form.");
  }
}
