import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { CLIP_TIMEOUT_MS, playClip, stopClip } from "../src/lib/audio";
import {
  CLIP_GAP_MS,
  HOLD_MS,
  TAP_STOP_WAIT_MS,
  createPressGesture,
  holdStart,
  isOwnPrompt,
  listenAfter,
  promptTexts,
  releaseAction,
  similarity,
  tapStart,
} from "../src/lib/voiceFlow";
import { UI } from "../src/content/ui";
import { VOICE } from "../src/content/messages";
import type { AppLang } from "../src/lib/i18n";

// ---- a fake <audio> element: the test decides when a clip has ended -------------------
const made: FakeAudio[] = [];
class FakeAudio {
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  paused = false;
  constructor(public src: string) { made.push(this); }
  play() { return Promise.resolve(); }
  pause() { this.paused = true; }
  end() { this.onended?.(); }
}
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  made.length = 0;
  (globalThis as unknown as { Audio: unknown }).Audio = FakeAudio;
});
afterEach(() => {
  stopClip();
  vi.useRealTimers();
});

describe("(a) listening waits for the prompt to finish", () => {
  it("playClip stays pending until the audio has really ended", async () => {
    let settled = false;
    const p = playClip("welcome", "hi", "female", false).then(() => { settled = true; });
    await flush();
    expect(made.length).toBe(1);
    expect(made[0].src).toBe("/audio/hi/welcome.mp3");
    expect(settled).toBe(false);
    made[0].end();
    await p;
    expect(settled).toBe(true);
  });

  it("the mic opens only after the clip has finished, plus the gap", async () => {
    const order: string[] = [];
    const sleep = async (ms: number) => { order.push(`sleep ${ms}`); };
    const prompt = playClip("welcome", "en", "female", false);
    const run = listenAfter(prompt, () => order.push("mic open"), () => true, sleep);
    await flush();
    expect(order).toEqual([]); // still speaking: nothing yet
    made[0].end();
    await run;
    expect(order).toEqual([`sleep ${CLIP_GAP_MS}`, "mic open"]);
  });

  it("muted, grey_company and a missing clip resolve at once", async () => {
    await playClip("welcome", "hi", "female", true);
    await playClip("grey_company", "hi", "female", false);
    expect(made.length).toBe(0);
    const p = playClip("welcome", "hi", "female", false);
    made[0].onerror?.(); // the file does not load
    await p;
  });

  it("never waits longer than the safety timeout", async () => {
    vi.useFakeTimers();
    let settled = false;
    void playClip("ask_batch", "hi", "female", false).then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(CLIP_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(settled).toBe(true);
  });

  it("a superseded listen does not open the mic", async () => {
    const open = vi.fn();
    let current = true;
    const prompt = playClip("pick_option", "en", "female", false);
    const run = listenAfter(prompt, open, () => current, async () => {});
    current = false; // the user tapped meanwhile
    made[0].end();
    await run;
    expect(open).not.toHaveBeenCalled();
  });

  it("stopClip ends a waiting prompt at once", async () => {
    let settled = false;
    void playClip("welcome", "hi", "female", false).then(() => { settled = true; });
    await flush();
    stopClip();
    await flush();
    expect(settled).toBe(true);
    expect(made[0].paused).toBe(true);
  });
});

describe("(b) tap stops the clip first", () => {
  it("cuts the voice, waits 300 ms, then starts listening", async () => {
    const calls: string[] = [];
    const sleep = async (ms: number) => { calls.push(`wait ${ms}`); };
    await tapStart({ stopClip: () => calls.push("stop"), startListening: () => calls.push("listen") }, sleep);
    expect(calls).toEqual(["stop", `wait ${TAP_STOP_WAIT_MS}`, "listen"]);
  });
});

describe("(c) the app's own prompt is never searched", () => {
  const LANGS: AppLang[] = ["hi", "en", "pa", "gu", "mr", "kn", "ta"];
  const regionalClips = (l: string) =>
    JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8")).exact as Record<string, string>;
  const clipsFor = (l: AppLang) => {
    const texts = promptTexts(l, l === "hi" || l === "en" ? undefined : JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8")).clips);
    return texts;
  };

  it("the welcome text in every language is recognised as the prompt", () => {
    for (const l of LANGS) {
      const welcome = l === "hi" || l === "en" ? VOICE.welcome.text[l] : JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8")).clips.welcome as string;
      expect(welcome, l).toBeTruthy();
      expect(isOwnPrompt(welcome, clipsFor(l)), l).toBe(true);
    }
  });

  it("a medicine name is never mistaken for the prompt, in any language", () => {
    for (const l of LANGS) {
      expect(isOwnPrompt("Dolo 650", clipsFor(l)), l).toBe(false);
      expect(isOwnPrompt("Crocin Advance", clipsFor(l)), l).toBe(false);
    }
  });

  it("one full sentence of a prompt, or a close rewording, is an echo", () => {
    expect(isOwnPrompt("Hello I am DawaShield", clipsFor("en"))).toBe(true);
    expect(isOwnPrompt("Please say the name of the medicine", clipsFor("en"))).toBe(true);
    expect(isOwnPrompt("दवा का नाम बोलिए", clipsFor("hi"))).toBe(true);
  });

  it("similarity is 1 for equal text and falls with each change", () => {
    expect(similarity("dolo", "dolo")).toBe(1);
    expect(similarity("dolo", "dola")).toBeGreaterThan(0.7);
    expect(similarity("dolo", "zzzzzzzz")).toBeLessThan(0.2);
  });

  it("regional prompt texts come from the reviewed dictionary (not empty)", () => {
    for (const l of ["pa", "gu", "mr", "kn", "ta"] as const) expect(Object.keys(regionalClips(l)).length).toBeGreaterThan(0);
  });
});

describe("(d) hold starts recording at once and release sends it", () => {
  it("holdStart cuts the voice and starts listening synchronously, without waiting", () => {
    const calls: string[] = [];
    holdStart({ stopClip: () => calls.push("stop"), startListening: () => calls.push("listen") });
    expect(calls).toEqual(["stop", "listen"]);
  });

  it("a hold of 400 ms or more starts at 400 ms and its release is sent", () => {
    vi.useFakeTimers();
    const h = { onTap: vi.fn(), onHoldStart: vi.fn(), onHoldEnd: vi.fn() };
    const g = createPressGesture(h);
    g.down(false);
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(h.onHoldStart).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(h.onHoldStart).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1100);
    g.up();
    expect(h.onHoldEnd).toHaveBeenCalledTimes(1);
    expect(h.onTap).not.toHaveBeenCalled();
    expect(releaseAction(1500)).toBe("send");
  });

  it("sliding off the button counts as release", () => {
    vi.useFakeTimers();
    const h = { onTap: vi.fn(), onHoldStart: vi.fn(), onHoldEnd: vi.fn() };
    const g = createPressGesture(h);
    g.down(false);
    vi.advanceTimersByTime(900);
    g.leave();
    expect(h.onHoldEnd).toHaveBeenCalledTimes(1);
  });
});

describe("(e) a very short hold falls back to tap behaviour", () => {
  it("a press under 400 ms is a tap", () => {
    vi.useFakeTimers();
    const h = { onTap: vi.fn(), onHoldStart: vi.fn(), onHoldEnd: vi.fn() };
    const g = createPressGesture(h);
    g.down(false);
    vi.advanceTimersByTime(200);
    g.up();
    expect(h.onTap).toHaveBeenCalledTimes(1);
    expect(h.onHoldStart).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(h.onHoldStart).not.toHaveBeenCalled();
  });

  it("a hold with under 0.8 s of audio is not sent: it keeps listening as a tap", () => {
    expect(releaseAction(HOLD_MS)).toBe("keep");
    expect(releaseAction(799)).toBe("keep");
    expect(releaseAction(800)).toBe("send");
  });

  it("while listening, a press is a tap that stops it (never a hold)", () => {
    vi.useFakeTimers();
    const h = { onTap: vi.fn(), onHoldStart: vi.fn(), onHoldEnd: vi.fn() };
    const g = createPressGesture(h);
    g.down(true);
    vi.advanceTimersByTime(2000);
    g.up();
    expect(h.onHoldStart).not.toHaveBeenCalled();
    expect(h.onTap).toHaveBeenCalledTimes(1);
  });
});

describe("(f) the hint and labels exist in all 7 languages", () => {
  const REG = ["pa", "gu", "mr", "kn", "ta"] as const;
  it("Hindi and English are in the UI dictionary", () => {
    expect(UI.holdHint.en).toBe("Hold the mic and say the medicine name");
    expect(UI.holdHint.hi).toBe("माइक दबाकर रखें और दवाई का नाम बोलें");
    for (const k of ["tapOrHold", "holdHint", "recordingRelease"] as const) {
      expect(UI[k].hi.trim(), k).not.toBe("");
      expect(UI[k].en.trim(), k).not.toBe("");
    }
  });
  it("the regional dictionaries translate the hint, the hold state and the screen-reader label", () => {
    for (const l of REG) {
      const exact = JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8")).exact as Record<string, string>;
      for (const en of [UI.holdHint.en, UI.recordingRelease.en, UI.tapOrHold.en]) {
        expect(exact[en], `${l}: ${en}`).toBeTruthy();
      }
    }
  });
});
