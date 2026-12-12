// iPhone (WebKit) batch step: what iOS dictation writes, iOS recognition refusing or staying silent,
// and the echo guard. Found by running the batch step under Playwright WebKit with iPhone emulation.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { extractSpokenBatch } from "../src/lib/spokenBatch";
import { createBatchMic, batchFallsBack, BROWSER_NO_RESULT_MS, type BatchMicDeps } from "../src/lib/batchMic";
import { promptTexts } from "../src/lib/voiceFlow";
import { CLIPS, VOICE } from "../src/content/messages";
import type { AppLang } from "../src/lib/i18n";

const LANGS: AppLang[] = ["hi", "en", "pa", "gu", "mr", "kn", "ta"];
const regionalClips = (l: AppLang) => (l === "hi" || l === "en" ? undefined : JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8")).clips as Record<string, string>);
const promptsFor = (l: AppLang) => promptTexts(l, regionalClips(l));
const readable = (s: string) => ["ok", "ambiguous"].includes(extractSpokenBatch(s, false).status);

describe("iOS dictation forms of 251TTF014 (English)", () => {
  const SAID = [
    "two five one tee tee eff zero one four",
    "Two five one tea tea F zero one four",
    "Two five one tea tea ef oh one four",
    "251 T. T. F. 014",
    "2 5 1 T. T. F. 0 1 4",
    "two five one T T ef oh one four",
    "251 double T eff 014",
    "Two five one double tea F zero one four",
    "251 TTF 014",
    "251TTF014",
    "251 tea tea F zero 14",
    "Two 51 TT eff 014",
    "251-T-T-F-014",
  ];
  for (const s of SAID) {
    it(`"${s}" gives 251TTF014`, () => {
      const r = extractSpokenBatch(s, false);
      expect(r.candidate).toBe("251TTF014");
      expect(["ok", "ambiguous"]).toContain(r.status);
      expect(r.transcript).toBe(s.trim()); // kept exactly as heard
    });
  }

  it("spelled digit and letter words are exact (no flags); dictated digits and letters are flagged for a check", () => {
    expect(extractSpokenBatch("two five one tea tea eff zero one four", false).status).toBe("ok");
    expect(extractSpokenBatch("251 TTF 014", false).status).toBe("ambiguous");
  });
});

describe("the batch said after its label (\"Batch\", \"B.No.\", \"B N O\")", () => {
  const SAID = [
    "Batch number 251 TTF 014",
    "Batch 251TTF014",
    "Batch no. 251 TTF 014",
    "batch number is two five one tea tea F oh one four",
    "B. No. 251 TTF 014",
    "B.No. 251TTF014",
    "B N O 251 TTF 014",
    "BNO 251TTF014",
    "The batch number is 251 TTF 014",
    "Lot 251TTF014",
  ];
  for (const s of SAID) {
    it(`"${s}" gives 251TTF014`, () => {
      expect(extractSpokenBatch(s, false).candidate).toBe("251TTF014");
      expect(readable(s)).toBe(true);
    });
  }
});

describe("never a guess: unclear or incomplete goes to manual entry", () => {
  const UNCLEAR = [
    "two five one", // too short
    "251 tea tea something 014", // an unknown word in the middle
    "251 Ttf 014", // mixed-case word: not read as letters
    "Batch number", // label only
    "B N O", // label only
    "Batch number 251 TTF 014 expiry", // a word that is not part of a batch
    "251 TTF 014 batch", // nothing after the label
    "Batch number 251 double", // dangling "double"
  ];
  for (const s of UNCLEAR) {
    it(`"${s}" is incomplete (manual entry)`, () => {
      const r = extractSpokenBatch(s, false);
      expect(r.status).toBe("incomplete");
      expect(readable(s)).toBe(false);
    });
  }
  it("the letter O stays O and is flagged; only the word \"oh\" or \"zero\" is 0", () => {
    const r = extractSpokenBatch("two five one T T F O one four", false);
    expect(r.candidate).toBe("251TTFO14");
    expect(r.ambiguous.some((a) => a.char === "O")).toBe(true);
  });
});

describe("Hindi dictation forms", () => {
  const SAID = [
    "दो पांच एक टी टी एफ ज़ीरो एक चार",
    "दो पाँच एक टी टी एफ शून्य एक चार",
    "टू फाइव वन टी टी एफ ज़ीरो वन फोर",
    "बैच नंबर 251 TTF 014",
    "बी एन ओ 251 TTF 014",
    "बी नो दो पांच एक टी टी एफ शून्य एक चार",
    "251 TTF 014",
  ];
  for (const s of SAID) {
    it(`"${s}" gives 251TTF014`, () => {
      expect(extractSpokenBatch(s, false).candidate).toBe("251TTF014");
      expect(readable(s)).toBe(true);
    });
  }
  it("an unclear Hindi word is incomplete", () => {
    expect(extractSpokenBatch("दो पांच एक टी टी कुछ एक चार", false).status).toBe("incomplete");
  });
});

describe("ask_batch: the voice spells B.No. as letters, the screen keeps B.No.", () => {
  it("English and Hindi screen text keep B.No. (it matches the strip)", () => {
    expect(VOICE.askBatch.text.en).toContain("B.No.");
    expect(VOICE.askBatch.text.hi).toContain("B.No.");
  });
  it("the English and Hindi clips say the letters, never \"B.No.\"", () => {
    const clip = CLIPS.find((c) => c.clip === "ask_batch")!;
    expect(clip.text.en).toBe("Now the batch number. Look for the letters B, N, O, or the word Batch, on the strip. Say it, type it, or show a photo.");
    expect(clip.text.hi).not.toContain("B.No.");
    expect(clip.text.hi).toContain("बी, एन, ओ");
  });
  it("the regional clips say the letters, never \"B.No.\"", () => {
    for (const l of ["pa", "gu", "mr", "kn", "ta"] as AppLang[]) {
      const t = regionalClips(l)!.ask_batch;
      expect(t, l).not.toContain("B.No.");
      expect(t, l).toMatch(/,.*,.*,/); // three letter names, each followed by a comma
    }
  });
  it("no prompt in any language reads as a batch number", () => {
    for (const l of LANGS) for (const p of promptsFor(l)) expect(readable(p), `${l}: ${p}`).toBe(false);
  });
});

// ---------- the batch mic on iPhone ----------

type End = (final: string, err?: string) => void;
function fakes(o: { listen?: "error" | "silent" | "words-no-end" | "ok" | "end-empty" | "start-failed"; err?: string; heard?: string; transcript?: string; lang?: AppLang } = {}) {
  const calls: string[] = [];
  const timers: { ms: number; fn: () => void; live: boolean }[] = [];
  const st = { onEnd: null as End | null, onText: null as ((t: string) => void) | null, clip: null as null | { stop(): void } };
  const deps: BatchMicDeps = {
    browser: () => true,
    canRecord: () => true,
    stopClip: () => calls.push("stopClip"),
    wait: async () => {},
    now: () => 0,
    after: (ms, fn) => { const t = { ms, fn, live: true }; timers.push(t); return () => { t.live = false; }; },
    listen: async (onText, onEnd) => {
      calls.push("listen-browser");
      st.onEnd = onEnd; st.onText = onText;
      const mode = o.listen ?? "ok";
      if (mode === "start-failed") { onEnd("", "start-failed"); return null; }
      if (mode === "error") queueMicrotask(() => onEnd("", o.err ?? "not-allowed"));
      if (mode === "ok") queueMicrotask(() => { onText(o.heard ?? ""); onEnd(o.heard ?? ""); });
      if (mode === "end-empty") queueMicrotask(() => onEnd("", "no-speech"));
      if (mode === "words-no-end") queueMicrotask(() => onText(o.heard ?? ""));
      return { stop: () => { calls.push("listen-stop"); if (mode === "ok") queueMicrotask(() => onEnd("", "no-speech")); } };
    },
    record: async (onDone) => {
      calls.push("record");
      const h = { stop: () => queueMicrotask(() => onDone(new Blob([new Uint8Array(2000)], { type: "audio/mp4" }))) };
      st.clip = h;
      return h;
    },
    transcribe: async () => { calls.push("transcribe"); return o.transcript ?? "251TTF014"; },
    prompts: () => promptsFor(o.lang ?? "en"),
    onBusy: () => {},
    onHeard: vi.fn(),
    onFail: vi.fn(),
  };
  const fire = (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn(); });
  return { deps, calls, st, timers, fire };
}
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0)); };

describe("batch mic: iOS refuses or ignores browser recognition", () => {
  for (const err of ["not-allowed", "service-not-allowed", "audio-capture"]) {
    it(`"${err}" records and transcribes instead (no error card)`, async () => {
      const f = fakes({ listen: "error", err });
      const mic = createBatchMic(f.deps);
      await mic.tap();
      await flush();
      expect(f.calls).toContain("record");
      f.st.clip?.stop(); // the recording ends
      await flush();
      expect(f.calls).toContain("transcribe");
      expect(f.deps.onHeard).toHaveBeenCalledWith("251TTF014");
      expect(f.deps.onFail).not.toHaveBeenCalled();
    });
  }

  it("after a refusal, the next attempt records straight away", async () => {
    const f = fakes({ listen: "error", err: "not-allowed" });
    const mic = createBatchMic(f.deps);
    await mic.tap(); await flush();
    f.st.clip?.stop(); await flush();
    const before = f.calls.filter((c) => c === "listen-browser").length;
    await mic.tap(); await flush();
    expect(f.calls.filter((c) => c === "listen-browser").length).toBe(before);
    expect(f.calls.filter((c) => c === "record").length).toBe(2);
  });

  it("no words within 8 s: the recogniser is stopped and the batch is recorded instead", async () => {
    const f = fakes({ listen: "silent" });
    const mic = createBatchMic(f.deps);
    await mic.tap(); await flush();
    expect(f.calls).not.toContain("record");
    f.fire(BROWSER_NO_RESULT_MS);
    await flush();
    expect(f.calls).toContain("listen-stop");
    expect(f.calls).toContain("record");
    f.st.onEnd?.("", "no-speech"); // a late end from the stopped recogniser is ignored
    f.st.clip?.stop(); await flush();
    expect(f.deps.onHeard).toHaveBeenCalledTimes(1);
    expect(f.deps.onHeard).toHaveBeenCalledWith("251TTF014");
    expect(f.deps.onFail).not.toHaveBeenCalled();
  });

  it("words heard but no end for 8 s: the words heard are used", async () => {
    const f = fakes({ listen: "words-no-end", heard: "two five one tea tea F zero one four" });
    const mic = createBatchMic(f.deps);
    await mic.tap(); await flush();
    f.fire(BROWSER_NO_RESULT_MS);
    await flush();
    expect(f.deps.onHeard).toHaveBeenCalledWith("two five one tea tea F zero one four");
    expect(f.calls).not.toContain("record");
  });

  it("the recogniser ends at once with no words (nobody stopped it): records instead", async () => {
    const f = fakes({ listen: "end-empty" });
    const mic = createBatchMic(f.deps);
    await mic.tap(); await flush();
    expect(f.calls).toContain("record");
  });

  it("the user stops it with no words: the error card, no recording", async () => {
    const f = fakes({ listen: "silent" });
    const mic = createBatchMic(f.deps);
    await mic.tap(); await flush();
    await mic.tap(); // stop
    f.st.onEnd?.("", "no-speech");
    await flush();
    expect(f.deps.onFail).toHaveBeenCalled();
    expect(f.calls).not.toContain("record");
  });

  it("recognition that cannot start records exactly once", async () => {
    const f = fakes({ listen: "start-failed" });
    const mic = createBatchMic(f.deps);
    await mic.tap(); await flush();
    expect(f.calls.filter((c) => c === "record").length).toBe(1);
  });

  it("the auto-listen after the prompt falls back the same way", async () => {
    const f = fakes({ listen: "error", err: "not-allowed" });
    const mic = createBatchMic(f.deps);
    mic.promptThenListen(Promise.resolve());
    await flush();
    expect(f.calls).toEqual(["listen-browser", "record"]);
  });

  it("the refusals that switch to recording; silence and a blocked mic alone do not", () => {
    for (const e of ["not-allowed", "service-not-allowed", "audio-capture", "aborted", "network", "unsupported", "start-failed", "language-not-supported"]) expect(batchFallsBack(e), e).toBe(true);
    for (const e of [undefined, "", "no-speech"]) expect(batchFallsBack(e), String(e)).toBe(false);
  });
});

describe("batch mic: the echo guard keeps a real batch that mentions \"Batch\"", () => {
  const REAL = ["Batch number 251 TTF 014", "Now the batch number 251 TTF 014", "Batch 251TTF014", "B N O 251 TTF 014", "two five one tea tea F zero one four"];
  for (const heard of REAL) {
    it(`"${heard}" reaches the batch rules`, async () => {
      const f = fakes({ listen: "ok", heard });
      const mic = createBatchMic(f.deps);
      await mic.tap(); await flush();
      expect(f.deps.onHeard).toHaveBeenCalledWith(heard);
    });
  }
  for (const l of LANGS) {
    it(`${l}: the ask_batch prompt itself is still never read as a batch`, async () => {
      const prompt = l === "hi" || l === "en" ? CLIPS.find((c) => c.clip === "ask_batch")!.text[l] : regionalClips(l)!.ask_batch;
      const f = fakes({ listen: "ok", heard: prompt, lang: l });
      const mic = createBatchMic(f.deps);
      await mic.tap(); await flush();
      expect(f.deps.onHeard).not.toHaveBeenCalled();
    });
  }
});

describe("speech: an error with no end event still finishes (WebKit)", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });
  it("onEnd arrives once, END_AFTER_ERROR_MS after the error", async () => {
    vi.useFakeTimers();
    let made: { onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; aborted: boolean } | null = null;
    class SR {
      lang = ""; interimResults = false; continuous = false;
      onresult = null; onerror: ((e: { error: string }) => void) | null = null; onend: (() => void) | null = null;
      aborted = false;
      constructor() { made = this; }
      start() { setTimeout(() => this.onerror?.({ error: "not-allowed" }), 100); } // and never "end"
      stop() {}
      abort() { this.aborted = true; }
    }
    vi.stubGlobal("self", { webkitSpeechRecognition: SR });
    vi.resetModules();
    const speech = await import("../src/lib/speech");
    const onEnd = vi.fn();
    await speech.listen("en", () => {}, onEnd);
    await vi.advanceTimersByTimeAsync(100 + speech.END_AFTER_ERROR_MS - 1);
    expect(onEnd).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onEnd).toHaveBeenCalledWith("", "not-allowed");
    expect(made!.aborted).toBe(true);
    made!.onend?.(); // a late end changes nothing
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
