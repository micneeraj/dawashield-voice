// Voice self-check on an iPhone-sized touch viewport, with a fake microphone and fake speech.
//   Browser recognition (hi, en): a stand-in recogniser that hears "Dolo 650" when listening
//     stops (on stop() or after 1.5 s of listening).
//   Recording (pa, gu, mr, kn, ta): Chromium's fake microphone; the transcription request to
//     Gemini is answered with "Dolo 650" (no key is needed). Everything else is the app's code.
// For each language it checks:
//   (1) wait:  the welcome plays to its end, then the mic opens (at least 400 ms later), and "Dolo 650" reaches matching.
//   (2) tap:   a tap during the welcome cuts the voice, then the mic opens.
//   (3) hold:  a press-and-hold during the welcome cuts the voice at once, the mic opens at once,
//              and releasing sends "Dolo 650" to matching. No long-press menu appears.
// Run (after npm run build and vite preview): node scripts/voice-check.mjs http://localhost:4173
import { chromium, devices } from "playwright";

const BASE = process.argv[2] || "http://localhost:4173";
const LANGS = (process.env.LANGS || "hi,en,pa,gu,mr,kn,ta").split(",");
const EXPECT = "Dolo 650";
const BATCH_VALUE = "251TTF014";
// The demo batch 251TTF014 said in each app language: digits in that language, letters as letter names.
const BATCH_SAID = {
  en: "two five one tee tee ef zero one four",
  hi: "दो पाँच एक टी टी एफ शून्य एक चार",
  pa: "ਦੋ ਪੰਜ ਇੱਕ ਟੀ ਟੀ ਐਫ ਸਿਫ਼ਰ ਇੱਕ ਚਾਰ",
  gu: "બે પાંચ એક ટી ટી એફ શૂન્ય એક ચાર",
  mr: "दोन पाच एक टी टी एफ शून्य एक चार",
  kn: "ಎರಡು ಐದು ಒಂದು ಟಿ ಟಿ ಎಫ್ ಸೊನ್ನೆ ಒಂದು ನಾಲ್ಕು",
  ta: "இரண்டு ஐந்து ஒன்று டி டி எஃப் பூஜ்யம் ஒன்று நான்கு",
};
// Unclear attempts that must go to manual entry, never to a guessed batch.
const BATCH_UNCLEAR = {
  en: "two five one",
  hi: "दो पाँच एक",
  pa: "ਦੋ ਪੰਜ ਇੱਕ",
  gu: "બે પાંચ એક",
  mr: "दोन पाच एक",
  kn: "ಎರಡು ಐದು ಒಂದು",
  ta: "இரண்டு ஐந்து ஒன்று",
};
// What the fake speech and the fake transcriber hear now (medicine first, then the batch).
let heard = EXPECT;

// Runs inside the page: timeline of clip playback and microphone opening.
const PROBE = () => {
  window.__log = [];
  const now = () => Math.round(performance.now());
  const log = (ev, extra = {}) => window.__log.push({ ev, t: now(), ...extra });
  window.__log_ = log;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    log("clip-start", { src: this.src });
    this.addEventListener("ended", () => log("clip-end", { src: this.src }), { once: true });
    return play.call(this);
  };
  const pause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () {
    if (!this.paused && this.currentTime < this.duration) log("clip-cut", { src: this.src });
    return pause.call(this);
  };
  const gum = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (gum) navigator.mediaDevices.getUserMedia = (c) => { log("mic-open", { how: "record" }); return gum(c); };
  // Stand-in browser recogniser (hi / en): hears "Dolo 650" when it stops, or after 1.5 s.
  class FakeRecognition {
    start() {
      log("mic-open", { how: "browser" });
      this.done = false;
      this.timer = setTimeout(() => this.finish(), 1500);
    }
    stop() { clearTimeout(this.timer); setTimeout(() => this.finish(), 0); }
    abort() { this.stop(); }
    finish() {
      if (this.done) return;
      this.done = true;
      const r = [Object.assign([{ transcript: window.__heard || "Dolo 650" }], { isFinal: true })];
      this.onresult?.({ results: r });
      this.onend?.();
    }
  }
  Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
  Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const at = (log, ev, from = 0) => log.find((x) => x.ev === ev && x.t >= from);
const welcomeEnd = (log) => log.find((x) => x.ev === "clip-end" && /\/welcome\.mp3$/.test(x.src));
const welcomeCut = (log) => log.find((x) => x.ev === "clip-cut" && /\/welcome\.mp3$/.test(x.src));
const logOf = (page) => page.evaluate(() => window.__log.slice());

async function fakeGemini(ctx) {
  // App Check stand-in (the proxy never reaches Google; the page's own request is answered here).
  await ctx.route(/content-firebaseappcheck\.googleapis\.com\/.*:exchange/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ token: "check", ttl: "3600s" }) }));
  await ctx.route(/firebasevertexai\.googleapis\.com\/.*:generateContent/, (route) => {
    const body = route.request().postData() || "";
    if (/inlineData/.test(body) && /audio\//.test(body)) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: heard }] }, finishReason: "STOP" }] }),
      });
    }
    // Name suggestions: fail fast, the rule-based match still answers.
    return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
}

async function newPage(browser, lang) {
  heard = EXPECT; // each page starts by hearing the medicine
  const ctx = await browser.newContext({ ...devices["iPhone 13"], permissions: ["microphone"], hasTouch: true });
  await ctx.addInitScript((l) => {
    localStorage.setItem("ds-ui-lang", l);
    if (l === "hi" || l === "en") localStorage.setItem("ds-lang", l);
    localStorage.setItem("ds-first-run-v2", "1");
    localStorage.setItem("ds-welcome-v1", "1");
    localStorage.setItem("ds-muted", "0");
  }, lang);
  await ctx.addInitScript(PROBE);
  await fakeGemini(ctx);
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByTestId("hero").waitFor();
  if (!["hi", "en"].includes(lang)) await page.waitForFunction((l) => document.documentElement.lang === l, lang, { timeout: 20000 });
  return { ctx, page };
}

async function touchAt(cdp, x, y, holdMs) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await sleep(holdMs);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function micCenter(page) {
  const box = await page.getByTestId("mic").boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function waitMatch(page, timeout = 60000) {
  const ok = await page.getByTestId("option").first().waitFor({ timeout }).then(() => true).catch(() => false);
  if (!ok) return { ok: false, options: [], transcript: "" };
  const options = (await page.getByTestId("option").allInnerTexts()).map((s) => s.split("\n")[0]);
  const transcript = (await page.getByTestId("transcript").innerText().catch(() => "")).replace(/[“”]/g, "").trim();
  return { ok: options.some((o) => o.includes("Dolo")), options, transcript };
}

async function batchStep(page, lang, phrase = BATCH_SAID[lang], confirmTimeout = 60000) {
  heard = phrase;
  await page.evaluate((h) => { window.__heard = h; }, phrase);
  await page.evaluate(() => { window.__log.length = 0; });
  await page.getByTestId("option").first().click();
  const micReady = await page.getByTestId("batch-mic").waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
  await page.waitForFunction(() => window.__log.some((x) => x.ev === "mic-open"), null, { timeout: 30000 }).catch(() => {});
  const log = await logOf(page);
  const askEnd = log.find((x) => x.ev === "clip-end" && /\/ask_batch\.mp3$/.test(x.src));
  const open = log.find((x) => x.ev === "mic-open" && (!askEnd || x.t >= askEnd.t));
  const confirmed = await page.waitForFunction((v) => [...document.querySelectorAll("input")].some((i) => i.value === v), BATCH_VALUE, { timeout: confirmTimeout }).then(() => true).catch(() => false);
  return { micReady, micAfterPromptMs: askEnd && open ? Math.round(open.t - askEnd.t) : null, confirmed };
}

// Unclear batch speech: must not reach the confirm screen with any batch value (manual entry or error card instead).
async function unclearBatchStep(browser, lang) {
  const { ctx, page } = await newPage(browser, lang);
  try {
    await page.getByTestId("speak-btn").click();
    await waitMatch(page);
    const r = await batchStep(page, lang, BATCH_UNCLEAR[lang], 8000);
    await sleep(4000);
    const guessed = await page.evaluate(() => [...document.querySelectorAll("input")].some((i) => /^251/.test(i.value)));
    const manual = await page.evaluate(() => !!document.querySelector("[role=alert]") || document.querySelectorAll("input").length > 0);
    return { guessed, manual, micReady: r.micReady };
  } finally {
    await ctx.close();
  }
}

async function run(browser, lang) {
  const res = { lang };
  // (1) wait
  {
    const { ctx, page } = await newPage(browser, lang);
    try {
      await page.getByTestId("speak-btn").click();
      await page.waitForFunction(() => window.__log.some((x) => x.ev === "clip-end" && /welcome\.mp3$/.test(x.src)), null, { timeout: 30000 }).catch(() => {});
      await page.waitForFunction(() => window.__log.some((x) => x.ev === "mic-open"), null, { timeout: 15000 }).catch(() => {});
      const log = await logOf(page);
      const end = welcomeEnd(log);
      const open = log.find((x) => x.ev === "mic-open" && (!end || x.t >= end.t));
      res.wait = {
        welcomeFinished: !!end,
        micOpenedAfterMs: end && open ? open.t - end.t : null,
      };
      const m = await waitMatch(page);
      res.wait.match = m.ok;
      res.wait.transcript = m.transcript;
      res.wait.topOption = m.options[0] ?? null;
      // (4) batch: the medicine is picked, ask_batch plays, the mic opens by itself, the batch reaches the confirm screen.
      res.batch = await batchStep(page, lang);
    } finally {
      await ctx.close();
    }
  }
  res.unclear = await unclearBatchStep(browser, lang);
  // (2) tap during the welcome
  {
    const { ctx, page } = await newPage(browser, lang);
    try {
      await page.getByTestId("speak-btn").click();
      await sleep(1000);
      const tapAt = Date.now();
      await page.getByTestId("mic").tap();
      await page.waitForFunction(() => window.__log.some((x) => x.ev === "mic-open"), null, { timeout: 10000 }).catch(() => {});
      const log = await logOf(page);
      const cut = welcomeCut(log);
      const open = log.find((x) => x.ev === "mic-open");
      res.tap = {
        voiceCutMs: cut ? cut.t - log[0].t : null,
        micOpened: !!open,
        micOpenAfterTapMs: open ? open.t - (log.find((x) => x.ev === "clip-start")?.t ?? open.t) : null,
        welcomeFinishedAnyway: !!welcomeEnd(log),
      };
      await sleep(1500);
      const listening = await page.getByTestId("mic").getAttribute("aria-pressed");
      if (listening === "true") await page.getByTestId("mic").tap(); // tap again: stop (regional recording)
      const m = await waitMatch(page);
      res.tap.match = m.ok;
      res.tap.transcript = m.transcript;
    } finally {
      await ctx.close();
    }
  }
  // (3) hold during the welcome
  {
    const { ctx, page } = await newPage(browser, lang);
    try {
      const cdp = await ctx.newCDPSession(page);
      await page.getByTestId("speak-btn").click();
      await sleep(1000);
      const c = await micCenter(page);
      const pressAt = await page.evaluate(() => performance.now());
      const hold = touchAt(cdp, c.x, c.y, 1600);
      await sleep(900);
      const mid = await logOf(page);
      await hold;
      const log = await logOf(page);
      const cut = welcomeCut(log);
      const open = log.find((x) => x.ev === "mic-open");
      const menu = await page.evaluate(() => {
        const el = document.querySelector("[data-testid=mic]");
        const cs = getComputedStyle(el);
        const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        const notPrevented = el.dispatchEvent(ev);
        return { callout: /touch-callout:\s*none/.test(el.getAttribute("style") || "") ? "none" : "", select: cs.userSelect, touchAction: cs.touchAction, menuBlocked: !notPrevented };
      });
      res.hold = {
        voiceCutMs: cut ? Math.round(cut.t - pressAt) : null,
        micOpenMs: open ? Math.round(open.t - pressAt) : null,
        welcomeFinishedAnyway: !!welcomeEnd(log),
        midHoldListening: mid.some((x) => x.ev === "mic-open"),
        ...menu,
      };
      const m = await waitMatch(page);
      res.hold.match = m.ok;
      res.hold.transcript = m.transcript;
    } finally {
      await ctx.close();
    }
  }
  return res;
}

const browser = await chromium.launch({
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
const out = [];
try {
  for (const lang of LANGS) {
    const r = await run(browser, lang);
    out.push(r);
    console.log(JSON.stringify(r));
  }
} finally {
  await browser.close();
}
const bad = [];
for (const r of out) {
  if (!r.wait?.match || !(r.wait.micOpenedAfterMs >= 350)) bad.push(`${r.lang} (1) wait`);
  if (!r.batch?.micReady || !(r.batch.micAfterPromptMs >= 350) || !r.batch.confirmed) bad.push(`${r.lang} (4) batch`);
  if (!r.unclear || r.unclear.guessed) bad.push(`${r.lang} (5) unclear batch guessed`);
  if (!r.tap?.micOpened || !(r.tap.voiceCutMs != null) || r.tap.welcomeFinishedAnyway) bad.push(`${r.lang} (2) tap`);
  // A hold is recognised at 400 ms by definition, so the voice is cut and the mic opens at about 400 ms (allow 150 ms for the device).
  if (!r.hold?.match || r.hold.voiceCutMs == null || r.hold.voiceCutMs > 550 || !(r.hold.micOpenMs <= 550) || r.hold.welcomeFinishedAnyway || !r.hold.menuBlocked || r.hold.touchAction !== "none") bad.push(`${r.lang} (3) hold`);
}
console.log(bad.length ? `FAILED: ${bad.join("; ")}` : `ALL PASSED: ${out.length} languages x 3 checks`);
process.exitCode = bad.length ? 1 : 0;
