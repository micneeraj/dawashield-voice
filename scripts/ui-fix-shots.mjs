// UI audit capture: screenshots of every screen and state, plus a DOM audit per screenshot.
//   iPhone 13 viewport with touch for hi, en, ta, kn (and every screen);
//   laptop viewport for Home and a RED result (hi, en).
// Writes docs/ui-audit/shots/<view>/<lang>-<screen>.png and docs/ui-audit/data/<view>-<lang>-<screen>.json.
// Speech, microphone and transcription are faked the same way as scripts/voice-check.mjs (no real audio).
// Run: node scripts/ui-audit-shots.mjs http://localhost:4173
import { chromium, devices } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BASE = process.argv[2] || "http://localhost:4173";
const OUT = "docs/ui-fixes";
const PHONE_LANGS = (process.env.LANGS || "hi,en,pa,gu,mr,kn,ta").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DICT = (l) => (l === "hi" || l === "en" ? {} : JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8")).exact ?? {});

// The page's own audit: text under 18px, targets under 48px, WCAG AA contrast, clipped text.
const AUDIT = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  const rgb = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const label = (el) => (el.innerText || el.getAttribute("aria-label") || el.value || el.tagName).trim().replace(/\s+/g, " ").slice(0, 60);
  const out = { smallText: [], smallTargets: [], lowContrast: [], clipped: [], counts: {} };
  const all = [...document.querySelectorAll("body *")].filter(vis);
  for (const el of all) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim()).map((n) => n.nodeValue.trim()).join(" ");
    if (!own) continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    if (fs < 18 && out.smallText.length < 40) out.smallText.push({ px: fs, text: own.slice(0, 50) });
    const fg = rgb(cs.color);
    const bg = bgOf(el);
    if (fg) {
      const a = fg.a;
      const mix = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
      const L1 = lum(mix), L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const large = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
      if (ratio < (large ? 3 : 4.5) && out.lowContrast.length < 40) out.lowContrast.push({ ratio: Math.round(ratio * 100) / 100, px: fs, text: own.slice(0, 50) });
    }
    if ((el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) && /hidden|clip/.test(cs.overflow + cs.overflowX + cs.overflowY) && out.clipped.length < 20) {
      out.clipped.push({ text: own.slice(0, 50) });
    }
  }
  for (const el of document.querySelectorAll("button, a, [role=button], input, select, textarea")) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if ((r.height < 48 || r.width < 48) && out.smallTargets.length < 40) out.smallTargets.push({ w: Math.round(r.width), h: Math.round(r.height), label: label(el) });
  }
  out.counts = { smallText: out.smallText.length, smallTargets: out.smallTargets.length, lowContrast: out.lowContrast.length, clipped: out.clipped.length };
  return out;
};

// Stand-in speech: "match" hears the medicine or batch, "hang" listens until stopped, "silent" hears nothing.
const PROBE = () => {
  window.__log = [];
  window.__mode = "match";
  class FakeRecognition {
    start() {
      window.__log.push({ ev: "mic-open" });
      if (window.__mode === "hang") return;
      this.timer = setTimeout(() => this.finish(), 1200);
    }
    stop() { clearTimeout(this.timer); setTimeout(() => this.finish(), 0); }
    abort() { this.stop(); }
    finish() {
      if (this.done) return;
      this.done = true;
      if (window.__mode === "silent") { this.onerror?.({ error: "no-speech" }); this.onend?.(); return; }
      this.onresult?.({ results: [Object.assign([{ transcript: window.__heard || "Dolo 650" }], { isFinal: true })] });
      this.onend?.();
    }
  }
  Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
  Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
};

let heard = "Dolo 650";
async function fakeGemini(ctx) {
  await ctx.route(/content-firebaseappcheck\.googleapis\.com\/.*:exchange/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ token: "check", ttl: "3600s" }) }));
  await ctx.route(/firebasevertexai\.googleapis\.com\/.*:generateContent/, (route) => {
    const body = route.request().postData() || "";
    if (/inlineData/.test(body) && /audio\//.test(body)) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: heard }] }, finishReason: "STOP" }] }) });
    }
    return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
}

const BATCH_SAID = {
  en: "two five one tee tee ef zero one four",
  hi: "दो पाँच एक टी टी एफ शून्य एक चार",
  ta: "இரண்டு ஐந்து ஒன்று டி டி எஃப் பூஜ்யம் ஒன்று நான்கு",
  kn: "ಎರಡು ಐದು ಒಂದು ಟಿ ಟಿ ಎಫ್ ಸೊನ್ನೆ ಒಂದು ನಾಲ್ಕು",
};

const results = [];
async function snap(page, view, lang, name, note = {}) {
  const dir = path.join(OUT, "shots", view);
  mkdirSync(dir, { recursive: true });
  mkdirSync(path.join(OUT, "data"), { recursive: true });
  await sleep(350);
  // What the screen really shows: the viewport at the top, then scrolled to the very end
  // (window and any scrolling layer: welcome overlay, desktop frame, open sheet).
  const file = path.join(dir, `${lang}-${name}.png`);
  const scrollAll = (toEnd) => page.evaluate((end) => {
    window.scrollTo(0, end ? document.documentElement.scrollHeight : 0);
    for (const el of document.querySelectorAll("*")) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 2) el.scrollTop = end ? el.scrollHeight : 0;
    }
  }, toEnd).catch(() => {});
  await scrollAll(false);
  await sleep(150);
  await page.screenshot({ path: file }).catch((e) => console.log("shot failed", name, e.message));
  const audit = await page.evaluate(AUDIT).catch((e) => ({ error: e.message }));
  await scrollAll(true);
  await sleep(250);
  const endFile = path.join(dir, `${lang}-${name}-end.png`);
  await page.screenshot({ path: endFile }).catch((e) => console.log("shot failed", name, e.message));
  // At the end of the scroll, nothing in <main> may sit under the bottom nav (skipped while a dialog covers the page).
  audit.underNav = await page.evaluate(() => {
    const navs = document.querySelectorAll("nav");
    const nav = navs[navs.length - 1];
    if (!nav || document.querySelector("[role=dialog]")) return [];
    const n = nav.getBoundingClientRect();
    if (n.height === 0 || n.top >= innerHeight) return [];
    const out = [];
    for (const el of document.querySelectorAll("main *")) {
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim()) || /^(BUTTON|INPUT|A|SUMMARY)$/.test(el.tagName);
      if (!own) continue;
      if (el.closest("details:not([open])") && !el.closest("summary")) continue; // collapsed content is not drawn
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
      if (r.bottom > n.top + 1 && r.top < n.bottom) out.push((el.innerText || el.tagName).trim().slice(0, 40));
    }
    return out.slice(0, 10);
  }).catch(() => ["eval failed"]);
  audit.counts = { ...(audit.counts || {}), underNav: audit.underNav.length };
  await scrollAll(false);
  const row = { view, lang, screen: name, file: file.replace(/\\/g, "/"), ...note, audit };
  writeFileSync(path.join(OUT, "data", `${view}-${lang}-${name}.json`), JSON.stringify(row, null, 1));
  results.push(row);
  console.log(view, lang, name, JSON.stringify(audit.counts ?? audit));
}

async function open(browser, { lang, view = "phone", welcome = false, extra = {} }) {
  const base = view === "phone" ? { ...devices["iPhone 13"], hasTouch: true } : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext({ ...base, permissions: ["microphone"] });
  await ctx.addInitScript((a) => {
    localStorage.setItem("ds-ui-lang", a.lang);
    if (a.lang === "hi" || a.lang === "en") localStorage.setItem("ds-lang", a.lang);
    localStorage.setItem("ds-first-run-v2", "1");
    localStorage.setItem("ds-muted", "0");
    if (!a.welcome) localStorage.setItem("ds-welcome-v1", "1");
  }, { lang, welcome });
  await ctx.addInitScript(PROBE);
  await fakeGemini(ctx);
  const page = await ctx.newPage();
  await page.goto(BASE + (extra.search ?? ""), { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  return { ctx, page };
}

async function navTab(page, index) {
  await page.locator('nav').last().locator('button').nth(index).click();
  await sleep(500);
}

async function runLang(browser, lang) {
  // Welcome and language picker: first visit, nothing stored yet.
  {
    const { ctx, page } = await open(browser, { lang, welcome: true });
    await snap(page, "phone", lang, "01-welcome");
    await ctx.close();
  }
  const { ctx, page } = await open(browser, { lang });
  try {
    await page.waitForFunction((l) => document.documentElement.lang === l || l === "hi" || l === "en", lang, { timeout: 20000 }).catch(() => {});
    await snap(page, "phone", lang, "02-home");

    // Voice check: listening, pick, batch, keypad, errors.
    heard = "Dolo 650";
    await page.evaluate(() => { window.__mode = "hang"; });
    await page.getByTestId("speak-btn").click();
    await page.waitForFunction(() => window.__log.some((x) => x.ev === "mic-open"), null, { timeout: 25000 }).catch(() => {});
    await sleep(300);
    await snap(page, "phone", lang, "03-voice-listening");
    await page.getByTestId("mic").tap().catch(() => {}); // stop listening (hang mode)
    await page.evaluate(() => { window.__mode = "match"; });
    await page.getByTestId("option").first().waitFor({ timeout: 40000 }).catch(() => {});
    await snap(page, "phone", lang, "04-voice-pick");
    heard = "hello there"; // not a batch: the batch step stays open so the keypad can be captured
    await page.getByTestId("option").first().click().catch(() => {});
    await page.getByTestId("batch-mic").waitFor({ timeout: 25000 }).catch(() => {});
    await sleep(2500);
    await snap(page, "phone", lang, "05-voice-batch");
    await page.getByTestId("keypad-open").click().catch(() => {});
    await sleep(400);
    await snap(page, "phone", lang, "06-batch-keypad");
    await page.getByTestId("keypad-done").click().catch(() => {});
    await sleep(300);
    heard = BATCH_SAID[lang] ?? BATCH_SAID.en;
    // Error state: nothing heard.
    await page.evaluate(() => { window.__mode = "silent"; });
    await page.getByTestId("batch-mic").click().catch(() => {});
    await sleep(2200);
    await snap(page, "phone", lang, "07-voice-error");
    await page.evaluate(() => { window.__mode = "match"; });
    // Confirm screen: the batch reached the confirm (photo) screen.
    heard = BATCH_SAID[lang] ?? BATCH_SAID.en;
    await page.getByTestId("batch-mic").click().catch(() => {});
    await page.waitForFunction(() => document.querySelector("[data-testid=confirm-screen]"), null, { timeout: 25000 }).catch(() => {});
    await sleep(500);
    await snap(page, "phone", lang, "08-confirm");

    // Type + keypad, Photo.
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(500);
    await page.getByTestId("type-btn").click();
    await sleep(500);
    await snap(page, "phone", lang, "09-type");
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await page.getByTestId("photo-btn").click();
    await sleep(500);
    await snap(page, "phone", lang, "10-photo");

    // Results: RED (demo, real CDSCO batch), GREY and AMBER (typed).
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await page.getByTestId("demo-btn").first().click();
    await page.getByTestId("result").waitFor({ timeout: 25000 }).catch(() => {});
    await sleep(600);
    const redLevel = await page.getByTestId("status-pill").first().innerText().catch(() => "");
    await snap(page, "phone", lang, "11-result-red", { level: redLevel.trim() });
    const dict = DICT(lang);
    const saveText = dict["Save to cabinet"] ?? (lang === "hi" ? "दवा पेटी में रखें" : "Save to cabinet");
    await page.locator("button").filter({ hasText: saveText }).first().click().catch(() => {});
    await sleep(500);
    await snap(page, "phone", lang, "12-result-red-sheet");
    await page.keyboard.press("Escape").catch(() => {});
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await page.getByTestId("type-btn").click();
    await page.getByTestId("name-input").fill("Paracetamol").catch(() => {});
    await page.getByTestId("type-batch").fill("ZZ9999").catch(() => {});
    await page.locator("form button[type=submit]").first().click().catch(() => {});
    await page.getByTestId("result").waitFor({ timeout: 25000 }).catch(() => {});
    await sleep(600);
    const greyLevel = await page.getByTestId("status-pill").first().innerText().catch(() => "");
    await snap(page, "phone", lang, "13-result-typed", { level: greyLevel.trim() });

    // Cabinet: empty, then with the saved RED medicine, and its expiry state.
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await navTab(page, 1);
    await snap(page, "phone", lang, "14-cabinet-empty");
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await page.getByTestId("demo-btn").first().click();
    await page.getByTestId("result").waitFor({ timeout: 25000 }).catch(() => {});
    await sleep(400);
    await page.locator("button").filter({ hasText: saveText }).first().click().catch(() => {});
    await sleep(500);
    await page.keyboard.press("Escape").catch(() => {});
    await navTab(page, 1);
    await sleep(600);
    await snap(page, "phone", lang, "15-cabinet-full");

    // Family (invite and alerts), Settings (contacts, alerts, language), Why, How.
    await navTab(page, 2);
    await snap(page, "phone", lang, "16-family");
    await navTab(page, 3);
    await snap(page, "phone", lang, "17-settings");
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await page.getByTestId("why-link").click().catch(() => {});
    await sleep(500);
    await snap(page, "phone", lang, "18-why");
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(400);
    await page.getByTestId("how-link").click().catch(() => {});
    await sleep(500);
    await snap(page, "phone", lang, "19-how");
  } catch (e) {
    console.log("runLang error", lang, e.message.split("\n")[0]);
  } finally {
    await ctx.close();
  }
  // Invite screen (opened from a family invite link).
  {
    const inv = await open(browser, { lang, extra: { search: "?invite=DEMO42" } });
    await snap(inv.page, "phone", lang, "20-invite");
    await inv.ctx.close();
  }
}

async function runLaptop(browser, lang) {
  const { ctx, page } = await open(browser, { lang, view: "laptop" });
  try {
    await snap(page, "laptop", lang, "01-home");
    await page.getByTestId("demo-btn").first().click();
    await page.getByTestId("result").waitFor({ timeout: 25000 }).catch(() => {});
    await sleep(600);
    const level = await page.getByTestId("status-pill").first().innerText().catch(() => "");
    await snap(page, "laptop", lang, "02-result-red", { level: level.trim() });
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
try {
  for (const lang of PHONE_LANGS) await runLang(browser, lang);
  for (const lang of ["en", "hi"]) await runLaptop(browser, lang);
} finally {
  await browser.close();
}
writeFileSync(path.join(OUT, "data", "_index.json"), JSON.stringify(results, null, 1));
console.log("captured", results.length, "screens");
