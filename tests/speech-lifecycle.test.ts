// MOCKED tests: a fake SpeechRecognition drives lib/speech.ts. They prove how the app handles
// recogniser events; they say nothing about how well Chrome recognises "Dolo 650" in real life.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { getDictionary } from "../src/lib/dictionary";
import { matchSpoken } from "../src/lib/phonetic";
import { medicinePhrase } from "../src/lib/spokenBatch";

class FakeSR {
  static last: FakeSR;
  static count = 0;
  lang = ""; interimResults = false; continuous = false;
  onresult: ((e: any) => void) | null = null; onerror: ((e: any) => void) | null = null; onend: (() => void) | null = null;
  stopped = 0; aborted = 0;
  constructor() { FakeSR.last = this; FakeSR.count++; }
  start() {} stop() { this.stopped++; } abort() { this.aborted++; }
  say(words: string, isFinal: boolean) { this.onresult?.({ results: [Object.assign([{ transcript: words }], { isFinal })] }); }
}

async function load() {
  vi.resetModules();
  vi.stubGlobal("self", globalThis);
  (globalThis as any).SpeechRecognition = FakeSR;
  return import("../src/lib/speech");
}

beforeEach(() => { vi.useFakeTimers(); FakeSR.count = 0; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete (globalThis as any).SpeechRecognition; });

describe("final versus interim transcripts", () => {
  it("a final result is passed on as heard", async () => {
    const { listen } = await load();
    const onEnd = vi.fn();
    await listen("en", () => {}, onEnd);
    FakeSR.last.say("Dolo 650", true);
    FakeSR.last.onend!();
    expect(onEnd).toHaveBeenCalledWith("Dolo 650", undefined);
  });
  it("interim words followed by an error are NOT reported as heard", async () => {
    const { listen } = await load();
    const onEnd = vi.fn();
    await listen("en", () => {}, onEnd);
    FakeSR.last.say("Dollar 650", false);
    FakeSR.last.onerror!({ error: "network" });
    FakeSR.last.onend!();
    expect(onEnd).toHaveBeenCalledWith("", "network");
  });
  it("an error that arrives after a final result keeps the final words", async () => {
    const { listen } = await load();
    const onEnd = vi.fn();
    await listen("en", () => {}, onEnd);
    FakeSR.last.say("Amoxicillin", true);
    FakeSR.last.onerror!({ error: "aborted" });
    FakeSR.last.onend!();
    expect(onEnd).toHaveBeenCalledWith("Amoxicillin", undefined);
  });
  it("ending with no speech and no error reports no-speech", async () => {
    const { listen } = await load();
    const onEnd = vi.fn();
    await listen("en", () => {}, onEnd);
    FakeSR.last.onend!();
    expect(onEnd).toHaveBeenCalledWith("", "no-speech");
  });
});

describe("lifecycle: a recogniser that never ends", () => {
  it("stop() with no 'end' event still finishes, exactly once, so the mic is never stuck on", async () => {
    const { listen, END_AFTER_STOP_MS } = await load();
    const onEnd = vi.fn();
    const l = await listen("en", () => {}, onEnd);
    FakeSR.last.say("Dolo 650", false);
    l!.stop();
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(END_AFTER_STOP_MS + 1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith("Dolo 650", undefined);
    expect(FakeSR.last.aborted).toBe(1);
    FakeSR.last.onend!(); // a late end changes nothing
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it("a normal end after stop() cancels the watchdog", async () => {
    const { listen, END_AFTER_STOP_MS } = await load();
    const onEnd = vi.fn();
    const l = await listen("en", () => {}, onEnd);
    FakeSR.last.say("Dolo 650", true);
    l!.stop();
    FakeSR.last.onend!();
    vi.advanceTimersByTime(END_AFTER_STOP_MS * 2);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(FakeSR.last.aborted).toBe(0);
  });
  it("each listen() uses a fresh recogniser: nothing leaks from a failed session into the next", async () => {
    const { listen } = await load();
    const a = vi.fn(), b = vi.fn();
    await listen("en", () => {}, a);
    const first = FakeSR.last;
    first.onerror!({ error: "network" }); first.onend!();
    await listen("en", () => {}, b);
    expect(FakeSR.last).not.toBe(first);
    FakeSR.last.say("Amoxicillin", true); FakeSR.last.onend!();
    first.say("stale", true); first.onend!(); // late events from the old session
    expect(b).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledWith("Amoxicillin", undefined);
    expect(a).toHaveBeenCalledTimes(1);
  });
});

describe("downstream medicine lookup (real dictionary, real dataset)", () => {
  const recs = JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
  const names = (t: string) => matchSpoken(medicinePhrase(t), getDictionary(recs), 4).map((m) => m.entry.name);
  it("correct transcripts resolve to the right medicine first", () => {
    expect(names("Dolo 650")[0]).toBe("Dolo 650");
    for (const t of ["Amoxicillin", "Amoxycillin", "amoxicilin", "அமோக்ஸிசிலின்".length ? "अमोक्सिसिलिन" : ""]) expect(names(t)[0]).toBe("Amoxicillin");
  });
  it("a mis-heard 'Dollar 650' is never a single confirmed answer: Dolo 650 is offered beside other options", () => {
    const n = names("Dollar 650");
    expect(n.length).toBeGreaterThan(1);
    expect(n).toContain("Dolo 650");
  });
  it("'$650' matches nothing, so the user is asked to retry rather than shown a guess", () => {
    expect(names("$650")).toEqual([]);
  });
});
