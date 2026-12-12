"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  Copy,
  Info,
  MessageCircle,
  OctagonAlert,
  Search,
  ShieldCheck,
  Square,
  TriangleAlert,
  Volume2,
} from "lucide-react";
import type {
  ForensicsReport,
  MarketCheck,
  PhotoVsTextCheck,
  RedFlagCategory,
  RedFlagSeverity,
  RiskLevel,
  ScriptLanguage,
} from "@/types/forensics";

// Every risk state pairs a pastel tile with its own icon and text label (never colour alone).
const RISK: Record<RiskLevel, { label: string; Icon: typeof ShieldCheck; tile: string }> = {
  LOW_RISK: { label: "SAFE TO PROCEED", Icon: ShieldCheck, tile: "bg-mint" },
  CAUTION: { label: "PROCEED WITH CAUTION", Icon: TriangleAlert, tile: "bg-canary" },
  HIGH_RISK: { label: "HIGH RISK — DO NOT TRANSFER", Icon: OctagonAlert, tile: "bg-petal" },
};

const SEVERITY: Record<RedFlagSeverity, { label: string; Icon: typeof ShieldCheck; cls: string }> = {
  high: { label: "High", Icon: OctagonAlert, cls: "bg-ink text-white" },
  medium: { label: "Medium", Icon: TriangleAlert, cls: "bg-white text-ink ring-1 ring-ink/20" },
  low: { label: "Low", Icon: Info, cls: "bg-white text-ash ring-1 ring-ink/10" },
};

// Pastel taxonomy: each red-flag category always gets the same flat colour.
const CATEGORY_TILE: Record<RedFlagCategory, string> = {
  "Visual Anomaly": "bg-lilac",
  Pricing: "bg-canary",
  "Payment / Deposit": "bg-petal",
  "Vague Claims": "bg-aqua",
};

const STATUS: Record<PhotoVsTextCheck["status"], { label: string; Icon: typeof ShieldCheck; cls: string }> = {
  verified: { label: "Verified in photos", Icon: CircleCheck, cls: "bg-mint" },
  unverified: { label: "Not shown", Icon: CircleHelp, cls: "bg-canary" },
  contradiction: { label: "Contradicts photos", Icon: CircleX, cls: "bg-petal" },
};

const PRICE: Record<MarketCheck["verdict"], { label: string; cls: string }> = {
  below: { label: "Below market", cls: "bg-petal" },
  fair: { label: "Around market price", cls: "bg-mint" },
  above: { label: "Above market", cls: "bg-canary" },
  unknown: { label: "Not enough price data", cls: "bg-pearl" },
};

const fmtRM = (n: number) => `RM${n.toLocaleString("en-MY")}`;

function MarketCard({ m }: { m: MarketCheck }) {
  const v = PRICE[m.verdict];
  const hasRange = m.lowRM !== null && m.highRM !== null;
  // Position of the asking price on a scale that spans the range with some margin either side.
  let marker: number | null = null;
  if (hasRange && m.askingRM !== null) {
    const span = Math.max(1, m.highRM! - m.lowRM!);
    const min = m.lowRM! - span * 0.6;
    const max = m.highRM! + span * 0.6;
    marker = Math.min(100, Math.max(0, ((m.askingRM - min) / (max - min)) * 100));
  }
  const rangeLeft = 100 * (0.6 / 2.2);
  const rangeWidth = 100 * (1 / 2.2);
  return (
    <Card title="Market check" subtitle="Live Google Search for current prices in Malaysia, compared with this listing.">
      <p className="text-lg leading-[1.25] tracking-[-0.01em]">{m.item}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-cream p-3">
          <p className={`${eyebrow} text-ash`}>Typical price now</p>
          <p className="mt-1 text-sm text-ink">{hasRange ? `${fmtRM(m.lowRM!)} – ${fmtRM(m.highRM!)}` : "Not found"}</p>
        </div>
        <div className="rounded-xl bg-cream p-3">
          <p className={`${eyebrow} text-ash`}>This listing</p>
          <p className="mt-1 text-sm text-ink">{m.askingRM !== null ? fmtRM(m.askingRM) : "Not visible"}</p>
        </div>
        <div className="col-span-2 flex items-center sm:col-span-1">
          <span className={`inline-flex rounded-full px-3 py-1.5 text-sm text-ink ${v.cls}`}>{v.label}</span>
        </div>
      </div>
      {marker !== null && (
        <div className="relative mt-5 h-2 rounded-full bg-pearl" aria-hidden="true">
          <div className="absolute inset-y-0 rounded-full bg-mint" style={{ left: `${rangeLeft}%`, width: `${rangeWidth}%` }} />
          <div className="absolute -top-1.5 h-5 w-1.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${marker}%` }} />
        </div>
      )}
      {m.summary && <p className="mt-4 text-sm leading-[1.45] text-ash">{m.summary}</p>}
      <div className="mt-4">
        <p className={`${eyebrow} flex items-center gap-1.5 text-ash`}>
          <Search className="h-3.5 w-3.5" aria-hidden="true" /> Searched Google for
        </p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {m.searches.map(({ query, url }) => (
            <li key={query}>
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex rounded-full border border-ink/15 px-2.5 py-1 text-xs text-ink underline-offset-2 transition-colors hover:bg-cream hover:underline"
                >
                  {query}
                  <span className="sr-only"> (Google results, opens in a new tab)</span>
                </a>
              ) : (
                <span className="inline-flex rounded-full border border-ink/10 px-2.5 py-1 text-xs text-ink">{query}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

const LANGS: { id: ScriptLanguage; label: string; speechLang: string }[] = [
  { id: "en", label: "English", speechLang: "en-GB" },
  { id: "ms", label: "Bahasa Melayu", speechLang: "ms-MY" },
  { id: "manglish", label: "Casual Manglish", speechLang: "en-GB" },
];

const eyebrow = "text-xs uppercase tracking-[0.03em]";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API is blocked on plain http / older browsers.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

function TrustGauge({ score }: { score: number }) {
  const [shown, setShown] = useState(0);
  const LEN = Math.PI * 80;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(score);
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1100);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [score]);

  return (
    <div className="relative w-44 shrink-0 sm:w-48" role="img" aria-label={`Trust score ${score} out of 100`}>
      <svg viewBox="0 0 200 112" className="w-full" aria-hidden="true">
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" strokeWidth="14" strokeLinecap="round" className="gauge-track" stroke="rgba(17,17,17,0.1)" />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          strokeWidth="14"
          strokeLinecap="round"
          className="gauge-bar"
          stroke="#111111"
          strokeDasharray={LEN}
          strokeDashoffset={LEN * (1 - shown / 100)}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center" aria-hidden="true">
        <span className="text-5xl leading-none tracking-[-0.04em] tabular-nums">
          {shown}
        </span>
        <span className="text-sm text-ink/60">/100</span>
        <p className={`${eyebrow} mt-1 text-ink/70`}>Trust score</p>
      </div>
    </div>
  );
}

function CopyButton({ text, label, className = "" }: { text: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }
      }}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm transition-colors ${className}`}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span>{copied ? "Copied!" : label}</span>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </button>
  );
}

function Card({
  title,
  subtitle,
  dark = false,
  children,
}: {
  title: string;
  subtitle?: string;
  dark?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-xl p-5 sm:p-6 ${dark ? "bg-charcoal text-white" : "border border-ink/10 bg-white"}`}>
      <h3 className="text-2xl leading-[1.1] tracking-[-0.02em]">{title}</h3>
      {subtitle && <p className={`mt-1.5 text-sm leading-[1.4] ${dark ? "text-white/70" : "text-ash"}`}>{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function ReportView({ report }: { report: ForensicsReport }) {
  const risk = RISK[report.riskLevel] ?? RISK.CAUTION;
  const [speaking, setSpeaking] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [lang, setLang] = useState<ScriptLanguage>("en");
  const [checked, setChecked] = useState<boolean[]>([]);

  useEffect(() => {
    setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => window.speechSynthesis?.cancel();
  }, []);

  function toggleSpeech() {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const flags = report.redFlags.slice(0, 3).map((f) => f.title);
    const text = [
      `${risk.label.replace("—", ".")}.`,
      `Trust score ${report.trustScore} out of 100.`,
      report.summaryForSpeech,
      flags.length ? `Top red flags: ${flags.join(". ")}.` : "No major red flags found.",
    ].join(" ");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.rate = 0.95;
    u.onend = u.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(u);
    setSpeaking(true);
  }

  const questions = report.verificationQuestions.map((q) => ({ ...q, text: q[lang] }));
  const allQuestions = questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n\n");
  const RiskIcon = risk.Icon;

  return (
    <div className="space-y-4">
      {report.demoMode && (
        <p role="status" className="flex gap-2 rounded-xl bg-lilac px-4 py-3 text-sm leading-[1.4] text-ink">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-medium">Offline sample report.</strong> {report.demoReason} This is a pre-written report for the
            bundled sample, not a live analysis.
          </span>
        </p>
      )}

      {/* ---------- Verdict ---------- */}
      <section className={`rounded-xl p-5 sm:p-7 ${risk.tile}`} aria-labelledby="verdict-label">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
          <TrustGauge score={report.trustScore} />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p
              id="verdict-label"
              className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-medium tracking-[0.02em] text-ink"
            >
              <RiskIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {risk.label}
            </p>
            <p className="mt-3 text-2xl leading-[1.15] tracking-[-0.02em] text-ink sm:text-[1.75rem]">{report.verdictHeadline}</p>
            {canSpeak && (
              <button
                type="button"
                onClick={toggleSpeech}
                aria-pressed={speaking}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm text-white transition-colors hover:bg-charcoal"
              >
                {speaking ? <Square className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
                {speaking ? "Stop reading" : "Read verdict aloud"}
              </button>
            )}
          </div>
        </div>
      </section>

      {report.marketCheck && <MarketCard m={report.marketCheck} />}

      {/* ---------- What Gemini read from the screenshot ---------- */}
      {report.extracted && (
        <Card title="Read from your screenshot" subtitle="Check this matches the post. If Gemini misread something, fix it in the form and inspect again.">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Platform", report.extracted.platform],
              ["Category", report.extracted.category],
              ["Price", report.extracted.askingPrice ? `RM ${report.extracted.askingPrice}` : ""],
              ["Location", report.extracted.location],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-cream p-3">
                <dt className={`${eyebrow} text-ash`}>{k}</dt>
                <dd className={`mt-1 text-sm leading-[1.3] ${v ? "text-ink" : "text-ash"}`}>{v || "Not visible"}</dd>
              </div>
            ))}
          </dl>
          {report.extracted.listingText && (
            <details className="mt-3 rounded-xl border border-ink/10 p-4 text-sm">
              <summary className="cursor-pointer text-ink">Post text Gemini read</summary>
              <p className="mt-2 whitespace-pre-line leading-[1.4] text-ink/80">{report.extracted.listingText}</p>
            </details>
          )}
        </Card>
      )}

      {/* ---------- Red flags ---------- */}
      <Card title="Red flags" subtitle={report.redFlags.length ? "Most serious first." : undefined}>
        {report.redFlags.length === 0 ? (
          <p className="flex items-center gap-2 text-ink">
            <CircleCheck className="h-5 w-5" aria-hidden="true" /> No red flags found in this listing.
          </p>
        ) : (
          <ul className="space-y-3">
            {report.redFlags.map((f, i) => {
              const s = SEVERITY[f.severity];
              return (
                <li key={i} className="rounded-xl bg-cream p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${s.cls}`}>
                      <s.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {s.label} severity
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs text-ink ${CATEGORY_TILE[f.category]}`}>{f.category}</span>
                  </div>
                  <p className="mt-3 text-lg leading-[1.25] tracking-[-0.01em]">{f.title}</p>
                  <p className="mt-1 text-sm leading-[1.45] text-ash">{f.explanation}</p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* ---------- Photo vs text ---------- */}
      {report.photoVsTextCheck.length > 0 && (
        <Card title="What it claims vs. what the photos show">
          <ul className="divide-y divide-ink/10">
            {report.photoVsTextCheck.map((c, i) => {
              const s = STATUS[c.status];
              return (
                <li key={i} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[1fr_1fr_11rem] sm:gap-4">
                  <p className="text-sm leading-[1.4]">
                    <span className={`block ${eyebrow} text-ash`}>Claim</span>“{c.claim}”
                  </p>
                  <p className="text-sm leading-[1.4] text-ink/80">
                    <span className={`block ${eyebrow} text-ash`}>Photos show</span>
                    {c.observation}
                  </p>
                  <p className="sm:text-right">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-ink ${s.cls}`}>
                      <s.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {s.label}
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* ---------- Missing proof ---------- */}
      {report.missingProof.length > 0 && (
        <Card title="Proof you haven't seen yet">
          <ul className="grid gap-2 sm:grid-cols-2">
            {report.missingProof.map((m, i) => (
              <li key={i} className="flex gap-2 rounded-xl bg-cream p-3 text-sm leading-[1.4]">
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {m}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* ---------- Feature 2: seller script (dark panel) ---------- */}
      {questions.length > 0 && (
        <Card dark title="Ask the seller" subtitle="Polite verification questions built from the flaws above. Copy and send.">
          <div role="radiogroup" aria-label="Message language" className="inline-flex flex-wrap gap-1 rounded-lg bg-white/10 p-1">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={lang === l.id}
                onClick={() => setLang(l.id)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  lang === l.id ? "bg-white text-ink" : "text-white/75 hover:text-white"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <ol className="mt-4 space-y-3" lang={LANGS.find((l) => l.id === lang)?.speechLang}>
            {questions.map((q, i) => (
              <li key={q.id} className="rounded-xl bg-white/[0.07] p-4">
                <p className={`${eyebrow} text-white/65`}>
                  Question {i + 1} · checks: {q.targetIssue}
                </p>
                <p className="mt-2 leading-[1.45] text-white">{q.text}</p>
                <CopyButton text={q.text} label="Copy" className="mt-3 bg-white/10 text-white hover:bg-white/20" />
              </li>
            ))}
          </ol>

          <div className="mt-5 flex flex-wrap gap-2">
            <CopyButton text={allQuestions} label="Copy all 3" className="bg-white text-ink hover:bg-pearl" />
            <a
              href={`https://wa.me/?text=${encodeURIComponent(allQuestions)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-mint px-3 py-2 text-sm text-ink transition-colors hover:bg-mint/80"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Send via WhatsApp
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        </Card>
      )}

      {/* ---------- Safe transaction checklist ---------- */}
      {report.safeChecklist.length > 0 && (
        <Card title="Safe transaction checklist" subtitle="Tick each step before money changes hands.">
          <ul className="space-y-1">
            {report.safeChecklist.map((item, i) => (
              <li key={i}>
                <label className="flex cursor-pointer gap-3 rounded-lg p-2.5 transition-colors hover:bg-cream">
                  <input
                    type="checkbox"
                    checked={!!checked[i]}
                    onChange={(e) => setChecked((c) => Object.assign([...c], { [i]: e.target.checked }))}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
                  />
                  <span className={`text-sm leading-[1.4] ${checked[i] ? "text-ash line-through" : "text-ink"}`}>{item}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ash" aria-live="polite">
            {checked.filter(Boolean).length} of {report.safeChecklist.length} done
          </p>
        </Card>
      )}

      <p className="px-1 text-xs leading-[1.4] text-ash">
        {report.demoMode ? "Offline sample" : "Analysed by Gemini"} · {new Date(report.analyzedAt).toLocaleString("en-MY")} · AI
        analysis assists your decision and does not replace physical inspection.
      </p>
    </div>
  );
}
