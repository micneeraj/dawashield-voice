// Generate the pre-recorded voice clips with Sarvam AI (Bulbul TTS).
// The key is read from .env (SARVAM_API_KEY) and never printed or stored elsewhere.
//   public/audio/hi/*.mp3  Hindi  (hi-IN)     from CLIPS in src/content/messages.ts
//   public/audio/en/*.mp3  English (en-IN)    from CLIPS in src/content/messages.ts
//   public/audio/<pa|gu|mr|kn|ta>/*.mp3       from public/i18n/<lang>.json "clips"
// Run: npm run audio            (hi + en; or LANGS=en to pick)
//      npm run audio:regional   (pa, gu, mr, kn, ta; or LANGS=kn,ta to pick)
// Only the reviewed text is sent to Sarvam: no instructions, no wrapper prompt.
import { mkdir, writeFile, rename, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { SarvamAIClient } from "sarvamai";
import { CLIPS } from "../src/content/messages.ts";

const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error("Set SARVAM_API_KEY in .env");
  process.exit(1);
}

const MODEL = "bulbul:v4-flash"; // latest Bulbul model per docs.sarvam.ai
const PACE = 0.9;

// One speaker per regional language. Female where Sarvam lists one; otherwise the listed male.
// Override with SPEAKER_<LANG>=name_lang_style if a speaker is rejected.
const REGIONAL = {
  pa: { lang: "pa-IN", speaker: process.env.SPEAKER_PA || "anand_pa_conversation" },
  gu: { lang: "gu-IN", speaker: process.env.SPEAKER_GU || "pooja_gu_conversational" },
  mr: { lang: "mr-IN", speaker: process.env.SPEAKER_MR || "ishita_mr_conversational" },
  kn: { lang: "kn-IN", speaker: process.env.SPEAKER_KN || "chaitra_kn_conversation" },
  ta: { lang: "ta-IN", speaker: process.env.SPEAKER_TA || "aravind_ta_ads" },
};

const VOICES = [
  { dir: "hi", lang: "hi-IN", speaker: "ritu_hi_customer_warm", text: "hi" },
  { dir: "en", lang: "en-IN", speaker: "neha_en_customer", text: "en" },
];

// LANGS unset -> hi and en. --regional -> the regional clips. LANGS=en or LANGS=pa,gu,... -> only those.
const REGIONAL_ALL = ["pa", "gu", "mr", "kn", "ta"];
const BASE_ALL = VOICES.map((v) => v.dir);
const LANGS = process.env.LANGS
  ? process.env.LANGS.split(",").map((s) => s.trim()).filter(Boolean)
  : process.argv.includes("--regional") ? REGIONAL_ALL : BASE_ALL;
const UNKNOWN = LANGS.filter((l) => !REGIONAL[l] && !BASE_ALL.includes(l));
if (UNKNOWN.length) {
  console.error(`Unknown LANGS: ${UNKNOWN.join(",")} (allowed: hi,en,pa,gu,mr,kn,ta)`);
  process.exit(1);
}

// Optional: CLIP=red,amber regenerates only those clips.
const ONLY = process.env.CLIP ? new Set(process.env.CLIP.split(",")) : null;

const client = new SarvamAIClient({ apiSubscriptionKey: key });

async function speak(text, lang, speaker, out) {
  let res;
  try {
    res = await client.textToSpeech.convert({
      text,
      language_code: lang,
      model: MODEL,
      speaker,
      pace: PACE,
      output_audio_codec: "mp3",
    });
  } catch (e) {
    // Report the API error without echoing request headers (which carry the key).
    console.error(`${out}: ${e?.statusCode ?? ""} ${JSON.stringify(e?.body ?? e?.message ?? e).slice(0, 300)}`);
    process.exit(1);
  }
  const buf = Buffer.from(res.audios.join(""), "base64");
  if (buf.length < 1000) {
    console.error(`${out}: audio too small (${buf.length} bytes)`);
    process.exit(1);
  }
  await writeFile(out, buf);
  // Keep the offline download small: speech at 32 kbps mono (needs ffmpeg on PATH; skipped otherwise).
  const r = spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-i", out, "-ac", "1", "-ar", "22050", "-b:a", "32k", out + ".tmp.mp3"]);
  if (r.status === 0) await rename(out + ".tmp.mp3", out);
  return buf.length;
}

for (const v of VOICES) {
  if (!LANGS.includes(v.dir)) continue;
  await mkdir(`public/audio/${v.dir}`, { recursive: true });
  for (const c of CLIPS) {
    if (ONLY && !ONLY.has(c.clip)) continue;
    const bytes = await speak(c.text[v.text], v.lang, v.speaker, `public/audio/${v.dir}/${c.clip}.mp3`);
    console.log(`${v.dir}/${c.clip}.mp3 ${bytes} bytes`);
  }
}

for (const lang of LANGS.filter((l) => REGIONAL[l])) {
  const { lang: code, speaker } = REGIONAL[lang];
  const dict = JSON.parse(await readFile(`public/i18n/${lang}.json`, "utf8"));
  await mkdir(`public/audio/${lang}`, { recursive: true });
  for (const [clip, text] of Object.entries(dict.clips)) {
    if (ONLY && !ONLY.has(clip)) continue;
    const bytes = await speak(text, code, speaker, `public/audio/${lang}/${clip}.mp3`);
    console.log(`${lang}/${clip}.mp3 ${bytes} bytes`);
  }
}
