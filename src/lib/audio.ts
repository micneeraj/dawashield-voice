// Spoken replies.
//   hi / en: pre-recorded Sarvam clips (public/audio/*), precached, work offline.
//            Browser speech is never used for these (it read Hindi in an American voice).
//   pa / gu / mr / kn / ta: the reviewed translated text (dict.clips) is read by the
//            browser's built-in speech synthesis, ONLY with a voice for that exact
//            language. No matching voice on the device = text only (never a wrong voice).
//            Pre-recorded clips: if the build made clips (index.json voice:
//            "sarvam", "gemini" or "azure"), those mp3s are played instead.
//            Regional clips are made at build time (npm run audio:regional, Azure
//            Speech), lazy-loaded per clip, never precached for offline.
//
// playClip() resolves only when the clip has really finished, so the voice screen can
// open the microphone after the app has stopped talking (otherwise it records itself).
import type { AppLang } from "./i18n";

/** Longest we wait for one clip. A stuck audio element or speech engine never blocks the app. */
export const CLIP_TIMEOUT_MS = 15000;

let current: HTMLAudioElement | null = null;
/** Bumped by stopClip(): a playback that started earlier must not carry on. */
let generation = 0;
/** Resolves the clip that is playing now (used by stopClip so no waiter is left hanging). */
let endPending: (() => void) | null = null;
let speaking = false;

/** Is the app speaking a clip right now? */
export function isSpeaking(): boolean {
  return speaking;
}

export function clipDir(lang: AppLang, _voice?: "female" | "male"): string {
  return lang;
}

const BCP: Record<string, string> = { pa: "pa-IN", gu: "gu-IN", mr: "mr-IN", kn: "kn-IN", ta: "ta-IN" };

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

/** Voices load asynchronously on Chrome; wait briefly for them. */
function voices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  const now = s.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      s.removeEventListener?.("voiceschanged", done);
      resolve(s.getVoices());
    };
    s.addEventListener?.("voiceschanged", done);
    setTimeout(done, 1500);
  });
}

/** Pure: pick a voice whose language is exactly this language (pa-IN, pa_IN or pa). Never another language. */
export function pickVoice<V extends { lang: string; localService?: boolean }>(list: V[], lang: string): V | null {
  const code = lang.slice(0, 2).toLowerCase();
  const ok = list.filter((v) => v.lang.replace("_", "-").toLowerCase().split("-")[0] === code);
  const india = ok.filter((v) => /-in$/i.test(v.lang.replace("_", "-")));
  const pool = india.length ? india : ok;
  return pool.find((v) => v.localService) ?? pool[0] ?? null;
}

/** Does this device have a voice for the regional language? */
export async function regionalVoiceAvailable(lang: AppLang): Promise<boolean> {
  if (!BCP[lang]) return true;
  return !!pickVoice(await voices(), lang);
}

/** Voice mode for a regional language, from public/i18n/index.json. "sarvam", "gemini" and "azure" are pre-recorded mp3s. */
export type RegionalMode = "sarvam" | "gemini" | "azure" | "browser";
export function isPrerecorded(mode: RegionalMode | undefined): boolean {
  return mode === "sarvam" || mode === "gemini" || mode === "azure";
}

export interface RegionalVoice { texts?: Record<string, string>; mode?: RegionalMode }

/** Plays one clip. Resolves when it has really finished (audio "ended", or the speech
 *  utterance "end"). Resolves at once when muted, when the clip is grey_company (audio
 *  off), or when playback cannot start. Never rejects, and never waits past CLIP_TIMEOUT_MS. */
export function playClip(clip: string, lang: AppLang, voice: "female" | "male", muted: boolean, regional?: RegionalVoice): Promise<void> {
  if (muted) return Promise.resolve();
  stopClip();
  // grey_company audio still has the old wording; playback is off until it is re-recorded. The file is kept.
  if (clip === "grey_company") return Promise.resolve();
  const my = generation;
  return new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(guard);
      if (endPending === finish) endPending = null;
      speaking = false;
      resolve();
    };
    const guard = setTimeout(finish, CLIP_TIMEOUT_MS);
    endPending = finish;
    speaking = true;
    void speakClip(clip, lang, voice, regional, () => my === generation, finish);
  });
}

async function speakClip(
  clip: string,
  lang: AppLang,
  voice: "female" | "male",
  regional: RegionalVoice | undefined,
  live: () => boolean,
  done: () => void,
): Promise<void> {
  if (lang === "hi" || lang === "en" || (isPrerecorded(regional?.mode) && regional?.texts?.[clip])) {
    const played = await playFile(`/audio/${clipDir(lang, voice)}/${clip}.mp3`);
    if (!live()) return; // stopped meanwhile: stopClip() already finished this clip
    if (played) return done();
    // Missing clip or autoplay blocked: the same text is always on screen.
    // Hindi / English stop here. A regional clip that failed to load tries the device voice below.
    if (lang === "hi" || lang === "en") return done();
  }
  const text = regional?.texts?.[clip];
  const s = synth();
  if (!text || !s) return done();
  const v = pickVoice(await voices(), lang);
  if (!live()) return;
  if (!v) return done(); // no voice for this language: text only
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = 0.9;
  u.onend = () => done();
  u.onerror = () => done();
  s.speak(u);
}

/** Resolves true when the file has played to its end, false when it could not play. */
function playFile(src: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let a: HTMLAudioElement;
    try {
      a = new Audio(src);
    } catch {
      resolve(false);
      return;
    }
    current = a;
    const fail = () => {
      if (current === a) current = null;
      resolve(false);
    };
    a.onended = () => {
      if (current === a) current = null;
      resolve(true);
    };
    a.onerror = fail;
    a.play().then(() => undefined, fail);
  });
}

/** Stops whatever is being said now. Any playClip() still waiting resolves at once. */
export function stopClip() {
  generation++;
  if (current) current.pause();
  current = null;
  synth()?.cancel();
  endPending?.();
}
