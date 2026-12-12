// Batch number in the 5 regional languages. MOCKED / logic tests: written transcripts and fake recognisers.
// They prove how the app reads and routes a batch; they say nothing about how well Chrome (en-IN) or Gemini
// hear a real voice.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createBatchMic, type BatchMicDeps } from "../src/lib/batchMic";
import { matchMedicine } from "../src/lib/match";
import { normalizeBatch } from "../src/lib/normalize";
import { extractSpokenBatch } from "../src/lib/spokenBatch";
import { extractRegionalBatch } from "../src/lib/spokenNumber";
import type { AlertRecord } from "../src/lib/types";

const j = JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
const records: AlertRecord[] = j.records ?? j;
const voice = readFileSync("src/screens/Voice.tsx", "utf8");

type L = "ta" | "kn" | "mr" | "gu" | "pa";
const LANGS: L[] = ["ta", "kn", "mr", "gu", "pa"];
// 251TTF014, said with English letters and the digits in the language: digit words, native digits, round numbers
const SAY: Record<L, { words: string; native: string; round: string; roundExpect: string }> = {
  ta: { words: "இரண்டு ஐந்து ஒன்று T T F பூஜ்யம் ஒன்று நான்கு", native: "௨௫௧ T T F ௦௧௪", round: "இருநூறு ஐம்பது T T F 014", roundExpect: "250TTF014" },
  kn: { words: "ಎರಡು ಐದು ಒಂದು T T F ಸೊನ್ನೆ ಒಂದು ನಾಲ್ಕು", native: "೨೫೧ T T F ೦೧೪", round: "ಇನ್ನೂರು ಐವತ್ತು T T F 014", roundExpect: "250TTF014" },
  mr: { words: "दोन पाच एक T T F शून्य एक चार", native: "२५१ T T F ०१४", round: "दोनशे पन्नास T T F 014", roundExpect: "250TTF014" },
  gu: { words: "બે પાંચ એક T T F શૂન્ય એક ચાર", native: "૨૫૧ T T F ૦૧૪", round: "બસો પચાસ T T F 014", roundExpect: "250TTF014" },
  pa: { words: "ਦੋ ਪੰਜ ਇੱਕ T T F ਸਿਫਰ ਇੱਕ ਚਾਰ", native: "੨੫੧ T T F ੦੧੪", round: "ਦੋ ਸੌ ਪੰਜਾਹ T T F 014", roundExpect: "250TTF014" },
};

describe.each(LANGS)("%s: batch number", (lang) => {
  const s = SAY[lang];
  it("typed: the batch is kept and checked the same as in English (case, spaces, O/0 untouched)", () => {
    expect(normalizeBatch("251ttf014")).toBe("251TTF014");
    expect(normalizeBatch("p0 3524")).toBe(normalizeBatch("P0 3524"));
    const r = matchMedicine({ name: "pantoprazole", batch: "P03524" }, records);
    expect(r.level).toBe("AMBER");
    expect(r.reason).toBe("company-unconfirmed");
  });
  it("spoken in English letters and digits", () => {
    for (const said of ["251TTF014", "two five one T T F zero one four", "2 5 1 T T F 0 1 4"]) {
      const r = extractRegionalBatch(said);
      expect(r.candidate, said).toBe("251TTF014");
      expect(["ok", "ambiguous"]).toContain(r.status);
    }
  });
  it("digits said in the language, letters in English: the right batch", () => {
    const r = extractRegionalBatch(s.words);
    expect(r.candidate).toBe("251TTF014");
    expect(r.status).toBe("ok");
    expect(r.transcript).toBe(s.words); // the screen shows what was heard
  });
  it("native-script digits", () => {
    const r = extractRegionalBatch(s.native);
    expect(r.candidate).toBe("251TTF014");
    expect(r.status).toBe("ok");
  });
  it("round-number words are read too (the old reader gave 'incomplete')", () => {
    expect(extractSpokenBatch(s.round, false).status).toBe("incomplete");
    const r = extractRegionalBatch(s.round);
    expect(r.candidate).toBe(s.roundExpect);
    expect(["ok", "ambiguous"]).toContain(r.status);
    expect(r.transcript).toBe(s.round);
  });
  it("what is not a batch stays not a batch (no guessing)", () => {
    for (const said of ["நன்றி", "hello", "", "ಹಲೋ"]) expect(["none", "incomplete"], said).toContain(extractRegionalBatch(said).status);
  });
});

describe("the regional batch mic: Chrome (en-IN) first, ONE fallback to recording + Gemini", () => {
  function fakes(o: { listenErr?: string; recordErr?: string; transcript?: string } = {}) {
    const calls: string[] = [];
    let clipStop: (() => void) | null = null;
    const deps: BatchMicDeps = {
      browser: () => true, canRecord: () => true, stopClip: () => {}, wait: async () => {}, now: () => 0,
      listen: async (_t, onEnd) => { calls.push("listen"); queueMicrotask(() => (o.listenErr ? onEnd("", o.listenErr) : onEnd("two five one T T F zero one four"))); return { stop() {} }; },
      record: async (onDone) => { calls.push("record"); clipStop = () => onDone(o.recordErr ? null : new Blob([new Uint8Array(2000)], { type: "audio/webm" }), o.recordErr); return { stop: () => clipStop?.() }; },
      transcribe: async () => { calls.push("transcribe"); return o.transcript ?? "251TTF014"; },
      prompts: () => [], onBusy: () => {}, onHeard: vi.fn(), onFail: vi.fn(),
    };
    return { deps, calls, stopClip: () => clipStop?.() };
  }
  const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };

  it("Chrome hears the batch: no recording, no Gemini", async () => {
    const f = fakes(); const m = createBatchMic(f.deps); await m.tap(); await flush();
    expect(f.calls).toEqual(["listen"]);
    expect(f.deps.onHeard).toHaveBeenCalledWith("two five one T T F zero one four");
  });
  for (const err of ["language-not-supported", "network", "service-not-allowed", "not-allowed", "no-speech"]) {
    it(`Chrome error "${err}": falls back to record + Gemini exactly once`, async () => {
      const f = fakes({ listenErr: err }); const m = createBatchMic(f.deps); await m.tap(); await flush();
      f.stopClip(); await flush();
      expect(f.calls.filter((c) => c === "listen").length).toBe(1);
      expect(f.calls.filter((c) => c === "record").length).toBe(1);
      expect(f.calls.filter((c) => c === "transcribe").length).toBe(1);
      expect(f.deps.onHeard).toHaveBeenCalledWith("251TTF014");
    });
  }
  it("no loop: when recording fails too, the error card is shown once and nothing restarts", async () => {
    const f = fakes({ listenErr: "network", recordErr: "mic" }); const m = createBatchMic(f.deps); await m.tap(); await flush(); f.stopClip(); await flush(); await flush();
    expect(f.deps.onFail).toHaveBeenCalledTimes(1);
    expect(f.calls.filter((c) => c === "listen").length).toBe(1);
    expect(f.calls.filter((c) => c === "record").length).toBe(1);
  });
});

describe("Voice.tsx wiring", () => {
  it("regional languages: browser recognition first, in English, whatever the medicine mic did", () => {
    expect(voice).toMatch(/browser: \(\) => browserSpeech && \(isRegional\(speechLang\) \|\| hearingRef\.current === "browser"\)/);
    expect(voice).toMatch(/listenLang: \(\) => \(isRegional\(speechLang\) \? "en" : speechLang\)/);
    expect(voice).toMatch(/listen\(bd\.current\.listenLang\(\), onText, onEnd\)/);
  });
  it("Gemini fallback still gets the app language; iPhone (no browser recognition) still records", () => {
    expect(voice).toMatch(/transcribeBatch\(clip, bd\.current\.lang\(\)\)/);
    expect(voice).toMatch(/browser: \(\) => browserSpeech &&/); // false without browser speech -> record
  });
  it("Hindi / English: unchanged (own language code, medicine mic's mode, plain reader, no new timeout)", () => {
    expect(voice).toMatch(/isRegional\(speechLang\) \? extractRegionalBatch\(text\) : extractSpokenBatch\(text, false\)/);
    expect(voice).toMatch(/isRegional\(bd\.current\.lang\(\)\) \? withTimeout\(p, 60000\) : p/);
  });
  it("the batch heard is always shown for confirmation: onHeard only goes to the confirm / type screens, never checks", () => {
    const h = voice.slice(voice.indexOf("onHeard: (text: string)"), voice.indexOf("onFail: () => setBatchError"));
    expect(h).toMatch(/toConfirm\(name, sb\)/);
    expect(h).not.toMatch(/runCheck/);
    const photo = readFileSync("src/screens/Photo.tsx", "utf8");
    expect(photo).toMatch(/data-testid="spoken-transcript"/); // heard text shown
    expect(photo).toMatch(/spoken-cancel/);
  });
});
