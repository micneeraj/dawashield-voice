import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createBatchMic, type BatchMicDeps } from "../src/lib/batchMic";
import { extractSpokenBatch } from "../src/lib/spokenBatch";
import { CLIP_GAP_MS, TAP_STOP_WAIT_MS } from "../src/lib/voiceFlow";

const BATCH = "two five one T T F zero one four";
const WELCOME = "Hello, I am DawaShield. Say the medicine name, or show a photo of the strip.";

function fakes(over: Partial<BatchMicDeps> & { browserFails?: boolean; transcript?: string; recordErr?: string } = {}) {
  const calls: string[] = [];
  const state = { recordStops: 0, listenStops: 0, clip: null as null | { stop(): void }, listenOnEnd: null as null | ((f: string, e?: string) => void) };
  const deps: BatchMicDeps = {
    browser: () => true,
    canRecord: () => true,
    stopClip: () => calls.push("stopClip"),
    wait: async (ms) => { calls.push(`wait ${ms}`); },
    now: () => 0,
    listen: async (_onText, onEnd) => {
      calls.push("listen-browser");
      state.listenOnEnd = onEnd;
      if (over.browserFails) queueMicrotask(() => onEnd("", "service-not-allowed"));
      return { stop: () => { state.listenStops++; queueMicrotask(() => onEnd("", "no-speech")); } };
    },
    record: async (onDone) => {
      calls.push("record");
      const handle = {
        stop: () => {
          state.recordStops++;
          queueMicrotask(() => over.recordErr ? onDone(null, over.recordErr) : onDone(new Blob([new Uint8Array(2000)], { type: "audio/webm" })));
        },
      };
      state.clip = handle;
      return handle;
    },
    transcribe: async () => { calls.push("transcribe"); return over.transcript ?? BATCH; },
    prompts: () => [WELCOME],
    onBusy: () => {},
    onHeard: vi.fn(),
    onFail: vi.fn(),
    ...over,
  };
  return { deps, calls, state };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("batch mic: fallback path", () => {
  it("browser recognition fails: records and transcribes, then hands the text to the batch rules", async () => {
    const f = fakes({ browserFails: true });
    const mic = createBatchMic(f.deps);
    await mic.tap();
    await flush();
    f.state.clip?.stop(); // the recording ends
    await flush(); await flush();
    expect(f.calls).toContain("record");
    expect(f.calls).toContain("transcribe");
    expect(f.deps.onHeard).toHaveBeenCalledWith(BATCH);
    expect(f.deps.onFail).not.toHaveBeenCalled();
    expect(extractSpokenBatch(BATCH, false).candidate).toBe("251TTF014");
  });

  it("regional languages record from the start (no browser recognition)", async () => {
    const f = fakes({ browser: () => false });
    const mic = createBatchMic(f.deps);
    await mic.tap();
    await flush();
    expect(f.calls).not.toContain("listen-browser");
    expect(f.calls[0]).toBe("stopClip");
  });

  it("a failed recording or an empty transcript shows the error card (onFail), never a guess", async () => {
    const a = fakes({ browser: () => false, recordErr: "audio-capture" });
    const ma = createBatchMic(a.deps);
    await ma.tap();
    await flush();
    a.state.clip?.stop(); // the recording ends with an error
    await flush(); await flush();
    expect(a.deps.onFail).toHaveBeenCalled();
    expect(a.deps.onHeard).not.toHaveBeenCalled();

    const b = fakes({ browser: () => false, transcript: "" });
    const mb = createBatchMic(b.deps);
    mb.holdStart();
    await flush();
    mb.holdEnd(); // released at 0 ms: too short, so it keeps listening (the test below covers the send path)
    b.state.clip?.stop();
    await flush(); await flush(); await flush();
    expect(b.deps.onFail).toHaveBeenCalled();
    expect(b.deps.onHeard).not.toHaveBeenCalled();
  });
});

describe("batch mic: tap and hold", () => {
  it("(b) tap cuts the voice first, waits 300 ms, then listens", async () => {
    const f = fakes({ browser: () => false });
    const mic = createBatchMic(f.deps);
    await mic.tap();
    expect(f.calls.slice(0, 3)).toEqual(["stopClip", `wait ${TAP_STOP_WAIT_MS}`, "record"]);
  });

  it("(d) hold cuts the voice at once and records while held; release sends it", async () => {
    let now = 0;
    const f = fakes({ browser: () => false, now: () => now });
    const mic = createBatchMic(f.deps);
    mic.holdStart();
    expect(f.calls[0]).toBe("stopClip"); // at once: no wait before recording
    expect(f.calls).not.toContain(`wait ${TAP_STOP_WAIT_MS}`);
    await flush();
    now = 1500;
    mic.holdEnd();
    await flush(); await flush();
    expect(f.state.recordStops).toBe(1);
    expect(f.deps.onHeard).toHaveBeenCalledWith(BATCH);
  });

  it("(e) a hold with under 0.8 s of audio is not sent: it keeps listening", async () => {
    let now = 0;
    const f = fakes({ browser: () => false, now: () => now });
    const mic = createBatchMic(f.deps);
    mic.holdStart();
    await flush();
    now = 500;
    mic.holdEnd();
    await flush(); await flush();
    expect(f.state.recordStops).toBe(0);
    expect(f.deps.onHeard).not.toHaveBeenCalled();
  });
});

describe("batch mic: echo guard", () => {
  it("(c) the app's own prompt is never read as a batch number; one quiet retry, then the error card", async () => {
    let now = 0;
    const f = fakes({ browser: () => false, transcript: WELCOME, now: () => now });
    const mic = createBatchMic(f.deps);
    mic.holdStart();
    await flush();
    now = 1500;
    mic.holdEnd();
    await flush(); await flush();
    expect(f.deps.onHeard).not.toHaveBeenCalled();
    // one retry is scheduled after the gap
    await new Promise((r) => setTimeout(r, CLIP_GAP_MS + 20));
    await flush(); await flush();
    expect(f.calls.filter((c) => c === "record").length).toBe(2);
    expect(f.deps.onFail).not.toHaveBeenCalled();
    // second echo: give up with the error card
    now += 1500; // the retry is already recording; released again
    mic.holdEnd();
    await flush(); await flush();
    expect(f.deps.onHeard).not.toHaveBeenCalled();
    expect(f.deps.onFail).toHaveBeenCalled();
  });

  it("the ask_batch prompt is spoken first; the mic opens only after it has finished", async () => {
    const f = fakes({ browser: () => false });
    const mic = createBatchMic(f.deps);
    let finish!: () => void;
    const prompt = new Promise<void>((r) => { finish = r; });
    mic.promptThenListen(prompt);
    await flush();
    expect(f.calls).not.toContain("record");
    finish();
    await new Promise((r) => setTimeout(r, CLIP_GAP_MS + 20));
    expect(f.calls).toContain("record");
  });
});

describe("long-press menu is blocked on the mic buttons", () => {
  // -webkit-touch-callout is an iOS-only property (Chromium drops it), so the rule is checked in the source.
  const src = ["src/components/MicButton.tsx"].map((f) => readFileSync(f, "utf8")).join("\n");
  it("the shared mic style sets no-callout, no selection, no touch action, and the context menu is prevented", () => {
    expect(src).toMatch(/WebkitTouchCallout:\s*"none"/);
    expect(src).toMatch(/WebkitUserSelect:\s*"none"/);
    expect(src).toMatch(/userSelect:\s*"none"/);
    expect(src).toMatch(/touchAction:\s*"none"/);
    expect(src).toMatch(/onContextMenu=\{\(e\)\s*=>\s*e\.preventDefault\(\)\}/);
  });
  it("the batch mic uses the same shared style and the same no-menu handler", () => {
    const voice = readFileSync("src/screens/Voice.tsx", "utf8");
    expect(voice).toMatch(/data-testid="batch-mic"[\s\S]*style=\{NO_MENU\}/);
    expect(voice).toMatch(/data-testid="batch-mic"[\s\S]*onContextMenu=\{\(e\) => e\.preventDefault\(\)\}/);
  });
});
