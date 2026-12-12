// Self-check for report normalization. Run: npm run check
import assert from "node:assert/strict";
import { normalizeReport, riskFromScore } from "../src/lib/report.ts";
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

// Bundled demo fallbacks must be valid reports whose risk level matches the score.
for (const [id, rep] of Object.entries(FALLBACK_REPORTS)) {
  const n = normalizeReport(rep);
  assert.equal(n.riskLevel, rep.riskLevel, `${id}: riskLevel must match score`);
  assert.equal(n.verificationQuestions.length, 3, `${id}: needs 3 questions`);
  assert.ok(n.safeChecklist.length >= 4, `${id}: needs 4-5 checklist items`);
}

console.log("report checks passed");
