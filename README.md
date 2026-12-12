# ListingShield 🛡️

**Secondhand & room-rental red-flag inspector for Malaysia.** Drop in screenshots from Carousell, Facebook Marketplace, Mudah or iBilik. Gemini cross-checks the photos against the listing text and tells you whether it's safe to transfer money, plus the exact questions to send the seller.

Built for the Vibe Coding Lounge @ DevFest George Town 2026.

**Live:** https://listingshield-blush.vercel.app (Vercel) · https://listingshield-610348758595.asia-southeast1.run.app (Google Cloud Run)

## Run locally

```bash
npm install
cp .env.example .env.local      # then paste your key from https://aistudio.google.com/apikey
npm run dev                     # http://localhost:3000
```

Production check:

```bash
npm run check       # report-normalisation self-test
npm run typecheck
npm run build && PORT=8080 npm start
```

Optional: `GEMINI_MODEL` (default `gemini-3.5-flash`) and `GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`, used automatically if the main model is overloaded, rate-limited or slow).

## Deploy to Google Cloud Run

```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud run deploy listingshield \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=YOUR_KEY
```

Cloud Build builds the `Dockerfile` (multi-stage, non-root, port 8080). The API key stays server-side. It is only read in `/api/analyze` and never sent to the browser.
(For production, store it in Secret Manager and use `--set-secrets GEMINI_API_KEY=gemini-key:latest`.)

## Deploy to Vercel

```bash
npx vercel link
npx vercel env add GEMINI_API_KEY production
npx vercel deploy --prod
```

## How it works

- `src/app/api/analyze/route.ts`: validates input (≤4 PNG/JPG/WEBP/HEIC images, ≤5 MB each), calls Gemini, and handles timeouts, bad keys, rate limits and malformed JSON.
- `src/lib/gemini.ts`: `@google/genai` call with `responseMimeType: "application/json"`, a strict `responseSchema`, and a Malaysia-specific scam-pattern system prompt.
- `src/lib/report.ts`: normalises the model output. Risk level is always derived from the trust score, so the badge can never contradict the gauge.
- `src/lib/fallbacks.ts`: pre-written reports for the 3 sample cases, served **only** if live AI is unavailable and always labelled "Offline sample report" in the UI.

---

## DevFest Submission Summary

**Problem statement:** Students, renters and buyers in Malaysia, especially in Penang's student and factory-worker rental market, regularly lose money to fake room rentals, stolen/stock photos, hidden hardware defects and "booking deposit" traps on Carousell, Facebook Marketplace, Mudah and iBilik. Victims usually only realise after transferring money.

**Key Feature 1: Multimodal Listing Forensics.** Just paste or drop a screenshot of the Facebook / Carousell / Mudah post, no typing needed. Gemini reads the platform, price, location and post text straight from the image (shown in a "Read from your screenshot" card and auto-filled into the form), then cross-examines the photos against the text and returns a 0–100 Trust Score with a clear verdict (`SAFE TO PROCEED` / `PROCEED WITH CAUTION` / `HIGH RISK — DO NOT TRANSFER`), categorised red flags (Visual Anomaly, Pricing, Payment / Deposit, Vague Claims), a claim-vs-photo check that exposes what the seller is hiding, and the proof you haven't seen yet. Three one-click sample cases let judges test it instantly.

**Key Feature 2: Seller Interrogation Script & Safe Meet-up Checklist.** Turns the exact flaws found into 3 polite, hard-to-fake proof requests (e.g. "a 10-second video with today's date on paper"). Switch between English, Bahasa Melayu and casual Manglish, copy each one or all 3, or send straight to WhatsApp. Also gives a 4–5 step listing-specific safety checklist you can tick off (Semak Mule account check, IMEI check, COD testing).

**Accessibility:** read-verdict-aloud (Web Speech API), WCAG AA colour contrast throughout, risk never shown by colour alone (icon + text label), full keyboard navigation, screen-reader labels and live regions, reduced-motion support, mobile-first layout.

**Google tech:** Gemini 3.5 Flash with automatic Flash-Lite failover (multimodal vision + structured JSON output) via `@google/genai`, deployed on Google Cloud Run.
