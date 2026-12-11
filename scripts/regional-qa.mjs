// Quality gate for the regional Sarvam clips (pa, gu, mr, kn, ta).
//   1. Size and duration: every clip must be >= 1 KB and its duration within
//      0.4x-2.2x of the expected duration (median seconds-per-character of that language).
//      Failing clips are listed for regeneration: CLIP=<a,b> npm run audio:regional LANGS=<lang>.
//   2. Speech-to-text (Sarvam saaras) on welcome, red_nsq and grey: must not contain English
//      instruction words, and character similarity to the reviewed text must be >= 0.8.
// Writes i18n/review/regional-check.json and prints a table.
// Run: node --env-file=.env scripts/regional-qa.mjs
import { readFile, readdir, stat, writeFile, mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { SarvamAIClient } from "sarvamai";

const LANGS = ["pa", "gu", "mr", "kn", "ta"];
const NAMES = { pa: "Punjabi", gu: "Gujarati", mr: "Marathi", kn: "Kannada", ta: "Tamil" };
const STT_LANG = { pa: "pa-IN", gu: "gu-IN", mr: "mr-IN", kn: "kn-IN", ta: "ta-IN" };
const CHECK_CLIPS = ["welcome", "red_nsq", "grey"];
const PASS = 0.8;
const ENGLISH_LEAK = /\b(read|aloud|slowly|kannada|tamil|marathi|gujarati|punjabi|warmly|clearly)\b/i;

const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });

function duration(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return Number(r.stdout.trim()) || 0;
}

// Normalised Levenshtein similarity (ignores whitespace and punctuation).
const norm = (s) => s.normalize("NFC").replace(/[\s\p{P}\p{S}]/gu, "");
function similarity(a, b) {
  a = [...norm(a)]; b = [...norm(b)];
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

async function transcribe(file, lang) {
  const res = await client.speechToText.transcribe({
    file: readFileSync(file),
    model: "saaras:v3",
    mode: "transcribe",
    language_code: lang,
  });
  return res.transcript ?? "";
}

const report = {};
const table = [];
for (const lang of LANGS) {
  const dict = JSON.parse(await readFile(`public/i18n/${lang}.json`, "utf8"));
  const dir = `public/audio/${lang}`;
  const clips = Object.entries(dict.clips);
  const rows = [];
  for (const [k, text] of clips) {
    const f = `${dir}/${k}.mp3`;
    let size = 0, dur = 0;
    try { size = (await stat(f)).size; dur = duration(f); } catch { /* missing */ }
    rows.push({ clip: k, chars: [...text].length, size, dur });
  }
  const perChar = rows.filter((r) => r.dur > 0 && r.chars > 0).map((r) => r.dur / r.chars).sort((a, b) => a - b);
  const median = perChar.length ? perChar[Math.floor(perChar.length / 2)] : 0;
  const retry = [];
  for (const r of rows) {
    const expected = median * r.chars;
    const ratio = expected ? r.dur / expected : 0;
    r.ratio = +ratio.toFixed(2);
    if (r.size < 1000 || ratio < 0.4 || ratio > 2.2) retry.push(r.clip);
  }

  const made = rows.filter((r) => r.size >= 1000).length;
  const scores = [];
  const stt = {};
  for (const k of CHECK_CLIPS) {
    if (!dict.clips[k]) continue;
    try {
      const got = await transcribe(`${dir}/${k}.mp3`, STT_LANG[lang]);
      const leak = ENGLISH_LEAK.test(got);
      const sim = similarity(dict.clips[k], got);
      stt[k] = { sim: +sim.toFixed(2), leak, got };
      scores.push(sim);
    } catch (e) {
      stt[k] = { error: String(e.message).slice(0, 160) };
    }
  }
  const leaked = Object.values(stt).some((s) => s.leak);
  const mean = scores.length === CHECK_CLIPS.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const pass = mean >= PASS && !leaked && retry.length === 0;
  report[lang] = { total: clips.length, made, retry, medianSecPerChar: +median.toFixed(4), stt: Object.fromEntries(Object.entries(stt).map(([k, v]) => [k, { sim: v.sim, leak: v.leak, error: v.error }])), mean: +mean.toFixed(2), pass };
  table.push({ lang, made: `${made}/${clips.length}`, retry: retry.join(",") || "-", check: CHECK_CLIPS.map((k) => (stt[k]?.sim !== undefined ? stt[k].sim.toFixed(2) : "err")).join(" "), mean: mean.toFixed(2), pass: pass ? "PASS" : "FAIL" });
}

await mkdir("i18n/review", { recursive: true });
await writeFile("i18n/review/regional-check.json", JSON.stringify({ when: new Date().toISOString(), model: "saaras:v3", threshold: PASS, report }, null, 1) + "\n");
console.table(table);
