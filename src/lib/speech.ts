// Speech to text with the browser Web Speech API. hi-IN / en-IN, plus pa-IN,
// gu-IN, mr-IN, kn-IN, ta-IN for the online regional languages. With the Hindi
// language pack installed Chrome recognises Hindi on the device, offline.
import { LANG_NAMES, isRegional, type AppLang } from "./i18n";
import { voiceTrace } from "./voiceFlow";

type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  processLocally?: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type SRCtor = { new (): SR; available?: (o: object) => Promise<string> };

const G = (typeof self === "undefined" ? {} : self) as unknown;
const Ctor = (G as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }).SpeechRecognition ||
  (G as { webkitSpeechRecognition?: SRCtor }).webkitSpeechRecognition;

export const speechSupported = !!Ctor;

/** After a recognition error, the longest we wait for its "end" before finishing anyway. */
export const END_AFTER_ERROR_MS = 1000;
/** After stop() was called, the longest we wait for the browser's "end" before finishing anyway.
 *  Without it a recogniser that never ends leaves the mic "on" and later taps are ignored until a page refresh. */
export const END_AFTER_STOP_MS = 3000;

/** How a voice screen starts hearing. Chrome recognition whenever the browser has it, for every language
 *  (the regional ones use their own code: ta-IN, kn-IN, mr-IN, gu-IN, pa-IN). Recording + Gemini only
 *  where the browser has no speech recognition at all (iPhone Safari). */
export function initialHearing(browserHasSpeech: boolean): "browser" | "record" {
  return browserHasSpeech ? "browser" : "record";
}

/** Chrome recognition ended without words. Should the app record and let Gemini transcribe instead?
 *  Hindi / English: only when the browser cannot do it here (unchanged). A regional language: also when
 *  it heard nothing or failed, since recognition for those languages is less reliable. The caller
 *  switches to recording once and never back, so this cannot loop. Mic permission and our own aborts
 *  never switch: recording would hit the same wall. */
export function recordInstead(lang: AppLang, err: string): boolean {
  if (browserFailed(err)) return true;
  if (!isRegional(lang)) return false;
  return err !== "not-allowed" && err !== "audio-capture" && err !== "aborted";
}

export interface Listener {
  stop(): void;
}

/** Can this browser recognise speech in this language? Hides the mic when not. */
export async function speechLangSupported(lang: AppLang): Promise<boolean> {
  if (!Ctor) return false;
  if (lang === "hi" || lang === "en") return true;
  // Newer Chrome can report per-language availability; older versions just try.
  if (typeof Ctor.available === "function") {
    try { return (await Ctor.available({ langs: [LANG_NAMES[lang].bcp], processLocally: false })) !== "unavailable"; } catch { return true; }
  }
  return true;
}

export async function listen(
  lang: AppLang,
  onText: (text: string, final: boolean) => void,
  onEnd: (finalText: string, error?: string) => void,
): Promise<Listener | null> {
  if (!Ctor) {
    onEnd("", "unsupported");
    return null;
  }
  const code = LANG_NAMES[lang].bcp;
  const rec = new Ctor();
  rec.lang = code;
  rec.interimResults = true;
  rec.continuous = false;
  // Prefer on-device recognition when the language pack is present.
  // Skipped under automated browsers: headless Chromium crashes the page when
  // SpeechRecognition.available({ processLocally: true }) is called (found in QA).
  const automated = typeof navigator !== "undefined" && navigator.webdriver === true;
  if (!automated && "processLocally" in rec && typeof Ctor.available === "function") {
    try {
      const st = await Ctor.available({ langs: [code], processLocally: true });
      if (st === "available") rec.processLocally = true;
    } catch {
      /* use default */
    }
  }
  let text = "";
  /** The last result the browser reported was final (not interim). */
  let finalSeen = false;
  let err: string | undefined;
  let ended = false;
  let endGuard: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(endGuard);
    // After an error, words that were never finalised are interim guesses ("Dollar 650"): report the
    // error instead, so the app retries or records rather than treating them as what the user said.
    const heard = err && !finalSeen ? "" : text.trim();
    const error = heard ? undefined : err || "no-speech";
    voiceTrace("sr-end", { text: heard, interimDropped: heard === "" && !!text.trim(), error });
    onEnd(heard, error);
  };
  rec.onresult = (e) => {
    let t = "";
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      t += e.results[i][0].transcript;
      final = e.results[i].isFinal;
    }
    text = t;
    finalSeen = final;
    voiceTrace("sr-result", { text: t, final });
    onText(t, final);
  };
  rec.onerror = (e) => {
    err = e.error;
    voiceTrace("sr-error", { error: e.error });
    // WebKit can report an error and never send "end": finish anyway, so the mic is never left open.
    clearTimeout(endGuard);
    endGuard = setTimeout(() => {
      if (ended) return;
      voiceTrace("sr-end-missing", { error: e.error });
      try { rec.abort(); } catch { /* already stopped */ }
      end();
    }, END_AFTER_ERROR_MS);
  };
  rec.onend = end;
  try {
    rec.start();
    voiceTrace("sr-start", { lang: code });
  } catch (e) {
    voiceTrace("sr-start-failed", { error: String((e as Error)?.name ?? e) });
    onEnd("", "start-failed");
    return null;
  }
  return {
    stop: () => {
      try { rec.stop(); } catch { /* already stopped */ }
      clearTimeout(endGuard);
      endGuard = setTimeout(() => {
        if (ended) return;
        voiceTrace("sr-end-missing-after-stop");
        try { rec.abort(); } catch { /* already stopped */ }
        end(); // the user asked to stop: the words heard so far are what they said
      }, END_AFTER_STOP_MS);
    },
  };
}

/** Pure: browser recognition errors that mean "this browser can't do it here",
 *  so we switch to recording + cloud transcript. Mic-permission and silence are not. */
export function browserFailed(err: string): boolean {
  return ["unsupported", "start-failed", "service-not-allowed", "network", "language-not-supported"].includes(err);
}
