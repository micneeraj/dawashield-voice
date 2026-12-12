// Pure rules for the voice screen, kept out of the React code so they can be tested.
//   - When the mic opens after the app has spoken (after the prompt, plus a short gap).
//   - The echo guard: a transcript that is the app's own prompt is never searched.
//   - The mic button gesture: tap, press-and-hold, release.
import { CLIPS } from "../content/messages";
import { isRegional, type AppLang } from "./i18n";

/** After a prompt finishes, the mic waits this long before it opens. */
export const CLIP_GAP_MS = 400;
/** Tap: wait this long after the voice is cut, then listen. */
export const TAP_STOP_WAIT_MS = 300;
/** A press this long or longer is a hold (push to talk). */
export const HOLD_MS = 400;
/** A hold must have this much audio before it is sent; a shorter one keeps listening as a normal tap. */
export const HOLD_MIN_AUDIO_MS = 800;
/** Character similarity at or above which a transcript is the app's own prompt. */
export const ECHO_SIMILARITY = 0.6;
/** Prompt sentences shorter than this are not compared on their own (they are too easy to match). */
const ECHO_MIN_SENTENCE = 10;

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Step trace for the voice checks. Does nothing unless a test page has set window.__voiceTrace. */
export function voiceTrace(ev: string, data: Record<string, unknown> = {}): void {
  const hook = (globalThis as { __voiceTrace?: (ev: string, data: Record<string, unknown>) => void }).__voiceTrace;
  if (typeof hook === "function") { try { hook(ev, data); } catch { /* tracing never breaks the app */ } }
}

/** Opens the mic once the prompt has finished, plus CLIP_GAP_MS. Does nothing if superseded
 *  (the user tapped, held, or the screen closed) before that. */
export async function listenAfter(prompt: Promise<void>, open: () => void, isCurrent: () => boolean, sleep: (ms: number) => Promise<void> = wait): Promise<void> {
  await prompt;
  await sleep(CLIP_GAP_MS);
  if (isCurrent()) open();
}

/** Tap while idle: cut the voice, wait, then listen exactly as before. */
export async function tapStart(d: { stopClip(): void; startListening(): void }, sleep: (ms: number) => Promise<void> = wait): Promise<void> {
  d.stopClip();
  await sleep(TAP_STOP_WAIT_MS);
  d.startListening();
}

/** Hold begins: cut the voice and start listening at once (no wait). */
export function holdStart(d: { stopClip(): void; startListening(): void }): void {
  d.stopClip();
  d.startListening();
}

/** Hold released: "send" the audio to matching, or "keep" listening as a normal tap when it was too short. */
export function releaseAction(heldMs: number): "send" | "keep" {
  return heldMs >= HOLD_MIN_AUDIO_MS ? "send" : "keep";
}

/** Lower-case, no punctuation or extra spaces; keeps letters of every script and digits. */
export function normalizeSpeech(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
}

/** Character similarity in 0..1 (1 - Levenshtein distance / longer length), on code points. */
export function similarity(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  const longest = Math.max(x.length, y.length);
  if (longest === 0) return 1;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[y.length] / longest;
}

/** Is this transcript the app's own spoken prompt? True when it is close to a whole prompt,
 *  or contains (or is close to) one full sentence of a prompt. */
export function isOwnPrompt(transcript: string, prompts: string[]): boolean {
  const heard = normalizeSpeech(transcript);
  if (!heard) return false;
  for (const prompt of prompts) {
    const whole = normalizeSpeech(prompt);
    if (!whole) continue;
    if (similarity(heard, whole) >= ECHO_SIMILARITY) return true;
    for (const part of prompt.split(/[।.?!]+/)) {
      const sentence = normalizeSpeech(part);
      if (sentence.length < ECHO_MIN_SENTENCE) continue;
      if (heard.includes(sentence) || similarity(heard, sentence) >= ECHO_SIMILARITY) return true;
    }
  }
  return false;
}

/** Every prompt the app can speak in the current language: the reviewed regional texts
 *  (dict.clips) for a regional language, otherwise the Hindi or English clip texts. */
export function promptTexts(lang: AppLang, regionalClips?: Record<string, string>): string[] {
  if (isRegional(lang)) return Object.values(regionalClips ?? {});
  const k = lang === "en" ? "en" : "hi";
  return CLIPS.map((c) => c.text[k]);
}

export interface PressHandlers {
  onTap(): void;
  onHoldStart(): void;
  onHoldEnd(): void;
}

/** Pointer gesture for the mic button. A press under HOLD_MS is a tap (on release). A longer
 *  press starts a hold at HOLD_MS, and its release ends it. Sliding off the button counts as
 *  release. While listening there is no hold: a press is a tap, which stops listening. */
export function createPressGesture(h: PressHandlers, schedule: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms), cancel: (t: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>)) {
  let press: { holdOn: boolean; timer: unknown } | null = null;
  const end = (fire: boolean) => {
    const p = press;
    if (!p) return;
    press = null;
    cancel(p.timer);
    if (!fire) return;
    if (p.holdOn) h.onHoldEnd();
    else h.onTap();
  };
  return {
    down(listening: boolean) {
      if (press) return;
      if (listening) { press = { holdOn: false, timer: null }; return; }
      const p = { holdOn: false, timer: null as unknown };
      p.timer = schedule(() => { p.holdOn = true; h.onHoldStart(); }, HOLD_MS);
      press = p;
    },
    /** Finger or mouse lifted. */
    up() { end(true); },
    /** Finger slid off the button: release. */
    leave() { end(true); },
    /** Gesture taken over by the browser (e.g. scroll): ends a hold, ignores a tap. */
    cancel() {
      const p = press;
      if (p && p.holdOn) end(true);
      else end(false);
    },
    isPressed() { return press !== null; },
  };
}
