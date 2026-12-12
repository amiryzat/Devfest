import { NextResponse } from "next/server";
import { analyzeListing, checkMarket } from "@/lib/gemini";
import { validateAnalyze } from "@/lib/validate";
import { normalizeReport } from "@/lib/report";
import { FALLBACK_REPORTS } from "@/lib/fallbacks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "Request body must be valid JSON.");
  }

  const input = validateAnalyze(body);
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
    // Live Google-grounded price check first (Cloud Run only; null elsewhere), then the forensic analysis uses it.
    const market = await checkMarket(input);
    const report = normalizeReport(await analyzeListing(input, apiKey, market));
    return NextResponse.json(market ? { ...report, marketCheck: market } : report);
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
