"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, ScanSearch, ShieldCheck, X } from "lucide-react";
import { SAMPLE_PRESETS, type SamplePreset } from "@/lib/samples";
import type { ExtractedListing, ForensicsReport, ListingCategory, UploadedImagePayload } from "@/types/forensics";
import ReportView from "./ReportView";
import ScrambledText from "./ScrambledText";

const CATEGORIES: ListingCategory[] = ["Room / Property Rental", "Electronics / Gadgets", "Vehicles", "Other"];
const MAX_IMAGES = 4;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const SCAN_STEPS = [
  "Reading listing text and price…",
  "Inspecting photos for watermarks, renders and cropped edges…",
  "Comparing price against Penang market rates…",
  "Checking payment and deposit terms…",
  "Writing your seller verification script…",
];


function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read image"));
    img.src = src;
  });
}

// Downscale before upload: keeps requests small and fast on venue wifi.
function toDataUrl(img: HTMLImageElement, type: "image/jpeg" | "image/png", max = 1600) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((img.naturalWidth || img.width) * scale);
  canvas.height = Math.round((img.naturalHeight || img.height) * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, 0.85);
}

function readRaw(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read file"));
    r.readAsDataURL(file);
  });
}

async function fileToPayload(file: File): Promise<UploadedImagePayload> {
  const url = URL.createObjectURL(file);
  try {
    const dataUrl = toDataUrl(await loadImage(url), "image/jpeg");
    return { name: file.name || "pasted-image.jpg", mimeType: "image/jpeg", dataUrl };
  } catch {
    // Browser can't decode it (e.g. HEIC in Chrome): send the original bytes, the server/Gemini can.
    return { name: file.name, mimeType: file.type, dataUrl: await readRaw(file) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function presetToPayload(p: SamplePreset): Promise<UploadedImagePayload[]> {
  try {
    const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(p.svgMockup)}`);
    return [{ name: p.imageName, mimeType: "image/png", dataUrl: toDataUrl(img, "image/png") }];
  } catch {
    return []; // text-only analysis still works
  }
}

export default function ListingShield() {
  const [category, setCategory] = useState<ListingCategory | "">(""); // "" = auto-detect from the screenshot
  const [askingPrice, setAskingPrice] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<UploadedImagePayload[]>([]);
  const [presetId, setPresetId] = useState<string | undefined>();
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState<"" | "reading" | "done">("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [report, setReport] = useState<ForensicsReport | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const inflight = useRef<AbortController | null>(null);
  const extractInflight = useRef<AbortController | null>(null);
  const imagesRef = useRef(images);
  imagesRef.current = images;

  useEffect(() => {
    if (!loading) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, SCAN_STEPS.length - 1)), 1800);
    return () => clearInterval(t);
  }, [loading]);

  // Read the screenshot right after it's added so the form fills itself. Never overwrites what the user typed.
  const readScreenshot = useCallback(async (imgs: UploadedImagePayload[]) => {
    extractInflight.current?.abort();
    const controller = new AbortController();
    extractInflight.current = controller;
    setReading("reading");
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: imgs }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (controller !== extractInflight.current) return;
      const ex: ExtractedListing | undefined = res.ok ? data.extracted : undefined;
      if (!ex) return setReading("");
      if (ex.category) setCategory((c) => c || ex.category);
      if (ex.askingPrice) setAskingPrice((v) => (v.trim() ? v : ex.askingPrice));
      if (ex.location) setLocation((v) => (v.trim() ? v : ex.location));
      if (ex.listingText) setDescription((v) => (v.trim() ? v : ex.listingText));
      setReading(ex.category || ex.askingPrice || ex.location || ex.listingText ? "done" : "");
    } catch {
      if (controller === extractInflight.current) setReading("");
    }
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    setNotice("");
    const imgs = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    const rejected = files.length - imgs.length;
    const tooBig = imgs.filter((f) => f.size > MAX_FILE_BYTES);
    const room = MAX_IMAGES - imagesRef.current.length;
    const accepted = imgs.filter((f) => f.size <= MAX_FILE_BYTES).slice(0, Math.max(0, room));

    const problems: string[] = [];
    if (rejected) problems.push(`${rejected} file(s) skipped: only images are supported.`);
    if (tooBig.length) problems.push(`${tooBig.length} image(s) over 15 MB skipped.`);
    if (imgs.length - tooBig.length > accepted.length) problems.push(`Maximum ${MAX_IMAGES} images.`);
    if (problems.length) setNotice(problems.join(" "));
    if (!accepted.length) return;

    const payloads = await Promise.all(accepted.map(fileToPayload));
    setPresetId(undefined);
    setImages((prev) => [...prev, ...payloads].slice(0, MAX_IMAGES));
    void readScreenshot([...imagesRef.current, ...payloads].slice(0, MAX_IMAGES));
  }, [readScreenshot]);

  // Cmd/Ctrl+V anywhere on the page adds screenshots.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      void addFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  async function analyze(payload: {
    category: ListingCategory | "";
    askingPrice: string;
    location: string;
    description: string;
    images: UploadedImagePayload[];
    presetId?: string;
  }) {
    if (!payload.images.length && payload.description.trim().length < 15) {
      setError("Add at least one screenshot or paste the listing description first.");
      return;
    }
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    const timeout = setTimeout(() => controller.abort(), 70_000);

    setLoading(true);
    setError("");
    setReport(null);
    window.speechSynthesis?.cancel();
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({ error: "The server returned an unreadable response." }));
      if (controller !== inflight.current) return; // a newer request replaced this one
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
      const rep = data as ForensicsReport;
      setReport(rep);
      // Fill in whatever the user didn't type with what Gemini read from the screenshot.
      const ex = rep.extracted;
      if (ex) {
        if (!payload.askingPrice.trim() && ex.askingPrice) setAskingPrice(ex.askingPrice);
        if (!payload.location.trim() && ex.location) setLocation(ex.location);
        if (!payload.description.trim() && ex.listingText) setDescription(ex.listingText);
        if (!payload.category && ex.category) setCategory(ex.category);
      }
      requestAnimationFrame(() => {
        reportRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        reportRef.current?.focus({ preventScroll: true });
      });
    } catch (e) {
      if (controller !== inflight.current) return;
      const err = e as Error;
      setError(err.name === "AbortError" ? "The analysis took too long. Please try again." : err.message);
    } finally {
      clearTimeout(timeout);
      if (controller === inflight.current) setLoading(false);
    }
  }

  async function runPreset(p: SamplePreset) {
    extractInflight.current?.abort();
    setReading("");
    const imgs = await presetToPayload(p);
    setCategory(p.category);
    setAskingPrice(p.askingPrice);
    setLocation(p.location);
    setDescription(p.description);
    setImages(imgs);
    setPresetId(p.id);
    setNotice("");
    await analyze({
      category: p.category,
      askingPrice: p.askingPrice,
      location: p.location,
      description: p.description,
      images: imgs,
      presetId: p.id,
    });
  }

  const edited = () => setPresetId(undefined); // a modified sample is a real analysis, no offline fallback

  const inputCls =
    "mt-1.5 block h-12 w-full rounded-xl border border-ink/10 bg-white px-4 text-base text-ink placeholder:text-ash transition-colors focus:border-ink focus:outline-none";
  const labelCls = "block text-sm text-ink";
  const optional = <span className="text-ash"> · optional</span>;

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3"
      >
        Skip to main content
      </a>

      {/* ---------- Sticky frosted nav ---------- */}
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink text-white" aria-hidden="true">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-lg leading-tight tracking-[-0.02em]">ListingShield</p>
              <p className="hidden truncate text-xs text-ash sm:block">Listing red-flag inspector for Malaysia</p>
            </div>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section aria-labelledby="hero-title" className="hero-wash -mt-16 px-4 pb-16 pt-28 sm:px-6 sm:pb-20 sm:pt-36">
          <div className="mx-auto max-w-[1200px] text-center">
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs uppercase tracking-[0.03em] text-ink">
              <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
              Listing forensics · Powered by Gemini
            </p>
            <ScrambledText
              as="h1"
              textAs="span"
              id="hero-title"
              className="mx-auto mt-6 max-w-4xl font-sans text-[clamp(3rem,11vw,5.25rem)] font-black uppercase leading-[0.85] tracking-[-0.03em] text-ink"
              radius={110}
              duration={1.2}
              speed={0.5}
              scrambleChars=".:"
              clickBurst
              intro
              loop
              loopDelay={4}
            >
              Don&apos;t transfer yet.
            </ScrambledText>
            <p className="mx-auto mt-6 max-w-2xl text-xl leading-[1.3] tracking-[-0.02em] text-ink sm:text-[1.75rem] sm:leading-[1.15]">
              Check any Carousell, Facebook, Mudah or iBilik listing before you send a single ringgit.
            </p>
            <ul className="mx-auto mt-10 grid max-w-4xl gap-3 text-left sm:grid-cols-3">
              {[
                ["Read", "Drop a screenshot. Gemini reads the price, place and post text.", "bg-lilac"],
                ["Inspect", "Photos vs. claims, pricing, deposit traps: every red flag explained.", "bg-petal"],
                ["Ask", "Polite proof requests in English, BM or Manglish, ready for WhatsApp.", "bg-canary"],
              ].map(([t, d, bg], i) => (
                <li key={t} className={`rounded-xl p-5 ${bg}`}>
                  <p className="text-xs uppercase tracking-[0.03em] text-ink/70">Step {i + 1}</p>
                  <p className="mt-2 text-2xl leading-[1.1] tracking-[-0.02em]">{t}</p>
                  <p className="mt-2 text-sm leading-[1.4] text-ink/80">{d}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- Workspace ---------- */}
        <div className="bg-cream px-4 py-12 sm:px-6 sm:py-20">
          <div className="mx-auto grid max-w-[1200px] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            {/* ---------- Input panel ---------- */}
            <section
              aria-labelledby="input-title"
              className="space-y-6 self-start rounded-xl border border-ink/10 bg-white p-5 sm:p-6 lg:sticky lg:top-24"
            >
              <div>
                <h2 id="input-title" className="text-2xl leading-[1.1] tracking-[-0.02em]">
                  Try a sample case
                </h2>
                <p className="mt-1.5 text-sm text-ash">One click fills the form and runs the full AI analysis.</p>
                <div className="mt-4 grid gap-2">
                  {SAMPLE_PRESETS.map((p, i) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={loading}
                      onClick={() => void runPreset(p)}
                      className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left text-ink transition-transform duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${
                        ["bg-lilac", "bg-petal", "bg-canary"][i % 3]
                      }`}
                    >
                      <span>{p.label}</span>
                      <span className="shrink-0 rounded-full bg-white/70 px-2.5 py-1 text-xs text-ink">{p.badge}</span>
                    </button>
                  ))}
                </div>
              </div>

              <form
                className="space-y-5 border-t border-ink/10 pt-6"
                onSubmit={(e) => {
                  e.preventDefault();
                  void analyze({ category, askingPrice, location, description, images, presetId });
                }}
              >
                <div>
                  <h2 className="text-2xl leading-[1.1] tracking-[-0.02em]">Or inspect your own</h2>
                  <p className="mt-1.5 text-sm text-ash">
                    A screenshot of the Facebook / Carousell post is enough. Gemini reads the price, location and text for you.
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    void addFiles(Array.from(e.dataTransfer.files));
                  }}
                  className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
                    dragOver ? "border-ink bg-lilac" : "border-ink/25 bg-cream"
                  }`}
                >
                  <ImagePlus className="mx-auto h-7 w-7 text-ink" aria-hidden="true" />
                  <p className="mt-2 text-sm text-ink">
                    Drop up to {MAX_IMAGES} screenshots, paste with{" "}
                    <kbd className="rounded border border-ink/15 bg-white px-1.5 py-0.5 font-sans text-xs">Ctrl/⌘ V</kbd>, or
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    disabled={images.length >= MAX_IMAGES}
                    className="mt-3 rounded-lg bg-ink px-4 py-2.5 text-sm text-white transition-colors hover:bg-charcoal disabled:opacity-50"
                  >
                    Choose photos
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/*,.heic,.heif"
                    multiple
                    className="sr-only"
                    aria-label="Upload listing screenshots or photos"
                    tabIndex={-1}
                    onChange={(e) => {
                      void addFiles(Array.from(e.target.files ?? []));
                      e.target.value = "";
                    }}
                  />
                </div>

                {notice && (
                  <p role="alert" className="rounded-xl bg-canary px-4 py-3 text-sm text-ink">
                    {notice}
                  </p>
                )}

                {images.length > 0 && (
                  <ul className="grid grid-cols-4 gap-2" aria-label="Attached images">
                    {images.map((img, i) => (
                      <li key={`${img.name}-${i}`} className="relative overflow-hidden rounded-lg border border-ink/10 bg-cream">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.dataUrl} alt={`Listing image ${i + 1}: ${img.name}`} className="aspect-square w-full object-cover" />
                        {loading && <span className="scanline" aria-hidden="true" />}
                        {!loading && (
                          <button
                            type="button"
                            onClick={() => {
                              setImages((prev) => prev.filter((_, j) => j !== i));
                              edited();
                            }}
                            aria-label={`Remove image ${i + 1}`}
                            className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-ink/80 text-white hover:bg-ink"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}

                {reading && (
                  <p role="status" className="flex items-center gap-2 text-sm text-ink">
                    {reading === "reading" ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    )}
                    {reading === "reading"
                      ? "Reading your screenshot…"
                      : "Filled in from your screenshot. Check the fields, then inspect."}
                  </p>
                )}
                      </li>
                    ))}
                  </ul>
                )}

                <label className={labelCls}>
                  Category
                    <select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value as ListingCategory | "");
                        edited();
                      }}
                      className={inputCls}
                    >
                      <option value="">Auto-detect from screenshot</option>
                      {CATEGORIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelCls}>
                    Asking price (RM){optional}
                    <input
                      inputMode="decimal"
                      value={askingPrice}
                      onChange={(e) => {
                        setAskingPrice(e.target.value);
                        edited();
                      }}
                      placeholder="e.g. 450"
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Location{optional}
                    <input
                      value={location}
                      onChange={(e) => {
                        setLocation(e.target.value);
                        edited();
                      }}
                      placeholder="e.g. Bayan Lepas"
                      className={inputCls}
                    />
                  </label>
                </div>
                <label className={labelCls}>
                  Listing description{optional}
                  <textarea
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      edited();
                    }}
                    rows={5}
                    maxLength={5000}
                    placeholder="Paste the seller's text, or leave empty to read it from the screenshot…"
                    className={`${inputCls} h-auto py-3 leading-[1.4]`}
                  />
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 text-base text-white transition-colors hover:bg-charcoal disabled:cursor-wait disabled:opacity-70"
                >
                  {loading ? (
                    <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ScanSearch className="h-5 w-5" aria-hidden="true" />
                  )}
                  {loading ? "Inspecting listing…" : "Inspect listing"}
                </button>
              </form>
            </section>

            {/* ---------- Report panel ---------- */}
            <section aria-labelledby="report-title" aria-busy={loading} className="min-w-0">
              <h2 id="report-title" className="sr-only">
                Forensic report
              </h2>
              <div ref={reportRef} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
                {loading && (
                  <div className="rounded-xl border border-ink/10 bg-white p-6 sm:p-8" role="status" aria-live="polite">
                    <div className="flex items-center gap-3">
                      <LoaderCircle className="h-6 w-6 animate-spin text-phoenix" aria-hidden="true" />
                      <p className="text-2xl leading-[1.1] tracking-[-0.02em]">Running listing forensics…</p>
                    </div>
                    <ol className="mt-6 space-y-3">
                      {SCAN_STEPS.map((s, i) => (
                        <li
                          key={s}
                          className={`flex items-center gap-3 text-sm ${i === step ? "font-medium text-ink" : "text-ash"}`}
                        >
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              i < step ? "bg-ink" : i === step ? "animate-pulse bg-phoenix" : "bg-pearl"
                            }`}
                            aria-hidden="true"
                          />
                          {s}
                          {i < step && <span className="sr-only">(done)</span>}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {!loading && error && (
                  <div role="alert" className="rounded-xl bg-petal p-6 text-ink">
                    <p className="text-xl leading-[1.2] tracking-[-0.02em]">Couldn&apos;t inspect this listing</p>
                    <p className="mt-2 text-sm">{error}</p>
                  </div>
                )}

                {!loading && !error && report && <ReportView report={report} />}

                {!loading && !error && !report && (
                  <div className="grid min-h-80 place-items-center rounded-xl border border-dashed border-ink/20 bg-white p-8 text-center">
                    <div className="max-w-sm">
                      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-lilac" aria-hidden="true">
                        <ScanSearch className="h-6 w-6 text-ink" />
                      </span>
                      <p className="mt-4 text-2xl leading-[1.1] tracking-[-0.02em]">Your report appears here</p>
                      <p className="mt-2 text-sm leading-[1.4] text-ash">
                        Try a sample case or add a listing. You&apos;ll get a trust score, red flags, a photo-vs-text check and a
                        ready-to-send seller script.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* ---------- Dark footer panel ---------- */}
      <footer className="bg-charcoal px-4 py-16 text-white sm:px-6 sm:py-20">
        <div className="mx-auto max-w-[1200px]">
          <p className="max-w-3xl text-[clamp(1.75rem,5vw,2.75rem)] leading-[1.1] tracking-[-0.04em]">
            Not sure about a listing? Don&apos;t transfer. Ask for proof first.
          </p>
          <p className="mt-6 max-w-3xl text-sm leading-[1.5] text-white/70">
            ListingShield&apos;s AI analysis helps you decide. It does not replace inspecting the item or property in person.
            Never transfer money you can&apos;t afford to lose. Report scams to the police (CCID) and check bank accounts at
            semakmule.rmp.gov.my.
          </p>
          <p className="mt-10 border-t border-white/15 pt-6 text-xs text-white/60">
            Built for the Vibe Coding Lounge · DevFest George Town 2026 · Powered by Gemini
          </p>
        </div>
      </footer>
    </div>
  );
}
