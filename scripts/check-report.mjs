// Self-check for report normalization. Run: npm run check
import assert from "node:assert/strict";
import { normalizeMarket, normalizeReport, riskFromScore } from "../src/lib/report.ts";
import { FALLBACK_REPORTS } from "../src/lib/fallbacks.ts";

assert.equal(riskFromScore(100), "LOW_RISK");
assert.equal(riskFromScore(70), "LOW_RISK");
assert.equal(riskFromScore(69), "CAUTION");
assert.equal(riskFromScore(40), "CAUTION");
assert.equal(riskFromScore(39), "HIGH_RISK");

// Out-of-range score is clamped and the model's contradictory riskLevel is overridden.
const r = normalizeReport({
  trustScore: 140.6,
  riskLevel: "HIGH_RISK",
  redFlags: [
    { severity: "low", category: "Pricing", title: "B", explanation: "" },
    { severity: "bogus", category: "nope", title: "A" },
    { severity: "high", title: "C" },
    { title: "" },
  ],
  verificationQuestions: [{ en: "1" }, { en: "2", ms: "dua" }, { en: "3" }, { en: "4" }, { ms: "no en" }],
  missingProof: ["x", "", 5],
});
assert.equal(r.trustScore, 100);
assert.equal(r.riskLevel, "LOW_RISK");
assert.deepEqual(r.redFlags.map((f) => f.title), ["C", "A", "B"]); // sorted high -> low, empty title dropped
assert.equal(r.redFlags[1].severity, "medium");
assert.equal(r.redFlags[1].category, "Vague Claims");
assert.equal(r.verificationQuestions.length, 3);
assert.equal(r.verificationQuestions[0].ms, "1"); // falls back to English
assert.equal(r.verificationQuestions[1].ms, "dua");
assert.deepEqual(r.missingProof, ["x"]);
assert.ok(r.verdictHeadline && r.summaryForSpeech);

assert.equal(normalizeReport({ trustScore: "12" }).riskLevel, "HIGH_RISK");
assert.equal(normalizeReport({ trustScore: 50 }).extracted, undefined); // nothing read -> no card
const ex = normalizeReport({ trustScore: 50, extracted: { platform: "Facebook", category: "Spaceship", askingPrice: "RM 1,250/month", location: " Gelugor " } }).extracted;
assert.deepEqual(ex, { platform: "Facebook", category: "", askingPrice: "1250", location: "Gelugor", listingText: "" });
assert.throws(() => normalizeReport({ trustScore: "abc" }));
assert.throws(() => normalizeReport({ trustScore: null }));
assert.throws(() => normalizeReport(null));

// Market check: only kept when Gemini actually searched; bad numbers cleaned.
assert.equal(normalizeMarket({ usedMarketLowRM: 2800, usedMarketHighRM: 3300, summary: "x" }, [], ""), null, "no search -> no card");
const html = '<style>.chip{}</style><a class="chip" href="https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc?x=1&amp;y=2">q1</a>'
  + '<a class="chip" href="javascript:alert(1)">q2</a><a class="chip" href="https://evil.example/x">q2</a>';
const mk = normalizeMarket({ item: "iPhone", usedMarketLowRM: "3300", usedMarketHighRM: 2800, askingPriceRM: 0, priceVerdict: "cheap", summary: "s" }, ["q1", "", "q2"], html);
assert.deepEqual([mk.lowRM, mk.highRM, mk.askingRM, mk.verdict], [2800, 3300, null, "unknown"]);
assert.deepEqual(mk.searches, [
  { query: "q1", url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc?x=1&y=2" },
  { query: "q2" }, // javascript: and non-Google links are dropped
]);
assert.equal(normalizeMarket({}, ["q"], ""), null, "searched but nothing usable -> no card");

// Bundled demo fallbacks must be valid reports whose risk level matches the score.
for (const [id, rep] of Object.entries(FALLBACK_REPORTS)) {
  const n = normalizeReport(rep);
  assert.equal(n.riskLevel, rep.riskLevel, `${id}: riskLevel must match score`);
  assert.equal(n.verificationQuestions.length, 3, `${id}: needs 3 questions`);
  assert.ok(n.safeChecklist.length >= 4, `${id}: needs 4-5 checklist items`);
}

console.log("report checks passed");
