// MOCKED tests: a fake SpeechRecognition drives lib/speech.ts. They prove which path the app picks, which
// language code it gives Chrome and what it does with the words. They say nothing about how well Chrome
// really recognises Tamil, Kannada, Marathi, Gujarati or Punjabi.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { getDictionary } from "../src/lib/dictionary";
import { latinPart, matchSpoken, matchSpokenRegional } from "../src/lib/phonetic";
import { medicinePhrase } from "../src/lib/spokenBatch";

class FakeSR {
  static last: FakeSR; static count = 0;
  lang = ""; interimResults = false; continuous = false;
  onresult: ((e: any) => void) | null = null; onerror: ((e: any) => void) | null = null; onend: (() => void) | null = null;
  constructor() { FakeSR.last = this; FakeSR.count++; }
  start() {} stop() {} abort() {}
  say(words: string, isFinal: boolean) { this.onresult?.({ results: [Object.assign([{ transcript: words }], { isFinal })] }); }
}
async function load(withSpeech = true) {
  vi.resetModules();
  vi.stubGlobal("self", globalThis);
  if (withSpeech) (globalThis as any).SpeechRecognition = FakeSR; else delete (globalThis as any).SpeechRecognition;
  return import("../src/lib/speech");
}
beforeEach(() => { vi.useFakeTimers(); FakeSR.count = 0; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete (globalThis as any).SpeechRecognition; });

const CODES = { ta: "ta-IN", kn: "kn-IN", mr: "mr-IN", gu: "gu-IN", pa: "pa-IN" } as const;
const REGIONAL = Object.keys(CODES) as (keyof typeof CODES)[];
const records = JSON.parse(readFileSync("public/data/nsq.json", "utf8")).records ?? JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
const dict = getDictionary(records);
const first = (t: string) => matchSpoken(medicinePhrase(t), dict, 4).map((m) => m.entry.name);

describe("regional languages use Chrome speech recognition first", () => {
  for (const l of REGIONAL) {
    it(`${l}: starts in browser mode and gives Chrome ${CODES[l]}`, async () => {
      const { initialHearing, listen, speechSupported } = await load();
      expect(speechSupported).toBe(true);
      expect(initialHearing(speechSupported)).toBe("browser");
      const onEnd = vi.fn();
      await listen(l, () => {}, onEnd);
      expect(FakeSR.count).toBe(1);
      expect(FakeSR.last.lang).toBe(CODES[l]);
      FakeSR.last.say("Dolo 650", true);
      FakeSR.last.onend!();
      expect(onEnd).toHaveBeenCalledWith("Dolo 650", undefined);
    });
  }
  it("Hindi and English are unchanged (hi-IN / en-IN, browser mode)", async () => {
    const { initialHearing, listen, speechSupported } = await load();
    expect(initialHearing(speechSupported)).toBe("browser");
    await listen("hi", () => {}, vi.fn()); expect(FakeSR.last.lang).toBe("hi-IN");
    await listen("en", () => {}, vi.fn()); expect(FakeSR.last.lang).toBe("en-IN");
  });
  it("a browser with no speech recognition (iPhone) still starts in record mode", async () => {
    const { initialHearing, speechSupported } = await load(false);
    expect(speechSupported).toBe(false);
    expect(initialHearing(speechSupported)).toBe("record");
  });
});

describe("falling back to recording + Gemini", () => {
  it("regional: switches on unsupported language, network error, silence and other errors", async () => {
    const { recordInstead } = await load();
    for (const l of REGIONAL) for (const err of ["language-not-supported", "network", "service-not-allowed", "unsupported", "start-failed", "no-speech", "bad-grammar"])
      expect(recordInstead(l, err), `${l} ${err}`).toBe(true);
  });
  it("regional: does not switch for a refused microphone or our own abort (recording would hit the same wall)", async () => {
    const { recordInstead } = await load();
    for (const l of REGIONAL) for (const err of ["not-allowed", "audio-capture", "aborted"]) expect(recordInstead(l, err), `${l} ${err}`).toBe(false);
  });
  it("Hindi / English: exactly as before (only when the browser cannot do it; silence shows the retry card)", async () => {
    const { recordInstead, browserFailed } = await load();
    for (const l of ["hi", "en"] as const) for (const err of ["language-not-supported", "network", "service-not-allowed", "unsupported", "start-failed", "no-speech", "not-allowed", "aborted", "audio-capture"])
      expect(recordInstead(l, err), `${l} ${err}`).toBe(browserFailed(err));
  });
  it("end to end with the fake recogniser: an error with no words reports the error, so the screen records instead", async () => {
    const { listen, recordInstead } = await load();
    for (const err of ["language-not-supported", "network", "no-speech"]) {
      const onEnd = vi.fn();
      await listen("ta", () => {}, onEnd);
      if (err !== "no-speech") FakeSR.last.onerror!({ error: err });
      FakeSR.last.onend!();
      const [heard, e] = onEnd.mock.calls[0];
      expect(heard).toBe("");
      expect(recordInstead("ta", e)).toBe(true);
    }
  });
  it("it cannot loop: the switch is one-way (record mode never asks for Chrome again)", async () => {
    // Voice.tsx sets hearing = "record" and only startListening's browser branch calls listen(); record errors never come back.
    const src = readFileSync("src/screens/Voice.tsx", "utf8");
    expect(src.match(/setHearing\(/g)?.length).toBe(1); // the one and only call is the switch to "record"
    expect(src).toMatch(/setHearing\("record"\)/);
    expect(src).not.toMatch(/setHearing\("browser"\)/);
  });
});

describe("lookup: the regional transcript first, then the English words in it", () => {
  it("latinPart keeps Latin words and numbers only", () => {
    expect(latinPart("எனக்கு Dolo 650 வேண்டும்")).toBe("Dolo 650");
    expect(latinPart("டோலோ 650")).toBe("");        // no Latin letters: nothing to retry
    expect(latinPart("Dolo 650")).toBe("Dolo 650");
  });
  it("a Tamil-script transcript is matched as heard", () => {
    expect(matchSpokenRegional("டோலோ 650", dict).via).toBe("regional");
    expect(matchSpokenRegional("டோலோ 650", dict).matches[0].entry.name).toBe("Dolo 650");
    expect(matchSpokenRegional("அமாக்ஸிசிலின்", dict).matches[0].entry.name).toMatch(/^Amoxicillin/i);
  });
  for (const l of REGIONAL) {
    it(`${l}: English names said in a regional sentence still find the medicine`, () => {
      const said = { ta: "எனக்கு Dolo 650 வேண்டும்", kn: "ನನಗೆ Dolo 650 ಬೇಕು", mr: "मला Dolo 650 पाहिजे", gu: "મને Dolo 650 જોઈએ છે", pa: "ਮੈਨੂੰ Dolo 650 ਚਾਹੀਦਾ ਹੈ" }[l];
      const r = matchSpokenRegional(said, dict);
      expect(r.matches.map((m) => m.entry.name)).toContain("Dolo 650");
    });
  }
  it("a plain English transcript in a regional language screen works the same as before", () => {
    expect(matchSpokenRegional("Dolo 650", dict).matches[0].entry.name).toBe("Dolo 650");
    expect(matchSpokenRegional("Amoxicillin", dict).matches[0].entry.name).toMatch(/^Amoxicillin/i);
  });
  it("the English retry only runs when the first try found nothing", () => {
    const r = matchSpokenRegional("டோலோ 650", dict);
    expect(r.via).toBe("regional");
  });
  it("nonsense finds nothing, so the screen shows the existing retry / type-it options", () => {
    for (const t of ["", "blah blah", "hello"]) {
      const r = matchSpokenRegional(t, dict);
      expect(r.matches, t).toEqual([]);
      expect(r.via).toBe("none");
    }
  });
  it("Hindi / English lookup still uses matchSpoken directly and is unaffected", () => {
    expect(first("Dolo 650")[0]).toBe("Dolo 650");
  });
});

describe("no auto-confirm", () => {
  it("a lookup only ever returns a list of candidates (up to 4), and Voice.tsx always routes it through the pick step", () => {
    const r = matchSpokenRegional("டோலோ", dict, 4);
    expect(r.matches.length).toBeGreaterThan(0);
    expect(r.matches.length).toBeLessThanOrEqual(4);
    const src = readFileSync("src/screens/Voice.tsx", "utf8");
    const u = src.slice(src.indexOf("async function understand"), src.indexOf("/** What was heard"));
    expect(u).toMatch(/setStep\("pick"\)/);
    expect(u).not.toMatch(/\bpick\(|toConfirm\(|runCheck/);   // understand() never picks or checks on its own
    expect(u).toMatch(/setNotUnderstood\(true\)/);            // empty result -> existing retry card, not a dead end
  });
});
