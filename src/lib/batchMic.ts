// The batch-number mic on the voice screen. Same rules as the medicine mic:
//   - browser recognition first (English, best for letters and digits); when it is unavailable
//     or fails, record and transcribe (the batch transcriber asks for characters only);
//   - tap: cut the voice, wait 300 ms, then listen (tap again to stop);
//   - press and hold: cut the voice at once and record while held; release sends it;
//     a hold with under 0.8 s of audio keeps listening as a normal tap;
//   - the app's own prompt is never read as a batch number: listen once more quietly, then fail;
//   - a failure is reported (the screen shows the error card: retry, or type it).
// The batch rules themselves (exact batch only, never guess) stay in spokenBatch.ts.
import { browserFailed } from "./speech";
import { isOwnPrompt, listenAfter, releaseAction, TAP_STOP_WAIT_MS, CLIP_GAP_MS } from "./voiceFlow";

export interface BatchMicDeps {
  /** Browser recognition is used first (false: record from the start, e.g. regional languages). Read at each start. */
  browser(): boolean;
  /** Recording is possible on this device. */
  canRecord(): boolean;
  stopClip(): void;
  wait(ms: number): Promise<void>;
  now(): number;
  listen(onText: (t: string) => void, onEnd: (final: string, err?: string) => void): Promise<{ stop(): void } | null>;
  record(onDone: (clip: Blob | null, err?: string) => void): Promise<{ stop(): void } | null>;
  transcribe(clip: Blob): Promise<string>;
  /** The app's own prompt texts in this language. */
  prompts(): string[];
  /** Mic state changes, for the screen. */
  onBusy(busy: boolean): void;
  /** The transcript was heard (not the app's prompt): the screen reads the batch from it. */
  onHeard(text: string): void;
  /** Nothing usable was heard, or the mic cannot work here: show the error card. */
  onFail(): void;
}

export interface BatchMic {
  /** Tap: while listening it stops; while idle the voice is cut, then listen. */
  tap(): Promise<void>;
  holdStart(): void;
  holdEnd(): void;
  /** Speak the prompt, then open the mic once it has finished (plus the gap). */
  promptThenListen(prompt: Promise<void>): void;
  /** Cancels any pending auto-listen (the screen is leaving or the user acted). */
  cancelPending(): void;
  isOn(): boolean;
}

export function createBatchMic(d: BatchMicDeps): BatchMic {
  let on = false;
  let rec: { stop(): void } | null = null;
  let clip: { stop(): void } | null = null;
  let releasePending = false;
  let holdAt = 0;
  let echoRetries = 0;
  let tok = 0;

  const finishOn = () => { on = false; d.onBusy(false); };

  function handle(text: string) {
    const heard = text.trim();
    if (!heard) { finishOn(); d.onFail(); return; }
    if (isOwnPrompt(heard, d.prompts())) {
      // The app's own prompt: listen once more, quietly. A second time, give up with the error card.
      if (echoRetries < 1) {
        echoRetries++;
        finishOn(); // the mic is closed again; the retry reopens it
        const my = tok;
        void d.wait(CLIP_GAP_MS).then(() => { if (my === tok) void start(); });
        return;
      }
      echoRetries = 0;
      finishOn();
      d.onFail();
      return;
    }
    echoRetries = 0;
    finishOn();
    d.onHeard(heard);
  }

  async function startRecord() {
    if (!d.canRecord()) { finishOn(); d.onFail(); return; }
    const r = await d.record(async (blob, err) => {
      clip = null;
      if (err || !blob) { finishOn(); d.onFail(); return; }
      let text = "";
      try { text = await d.transcribe(blob); } catch { finishOn(); d.onFail(); return; }
      handle(text);
    });
    clip = r;
    if (!r) { finishOn(); d.onFail(); return; }
    if (releasePending) { releasePending = false; r.stop(); }
  }

  async function startBrowser() {
    const r = await d.listen(() => {}, (final, err) => {
      rec = null;
      if (final) { handle(final); return; }
      if (err && browserFailed(err) && d.canRecord()) { void startRecord(); return; } // browser recognition unavailable: record instead
      finishOn();
      d.onFail();
    });
    rec = r;
    if (!r) { if (!d.canRecord()) { finishOn(); d.onFail(); } else { void startRecord(); } return; }
    if (releasePending) { releasePending = false; r.stop(); }
  }

  async function start() {
    if (on) return;
    on = true;
    d.onBusy(true);
    releasePending = false;
    if (d.browser()) await startBrowser();
    else await startRecord();
  }

  function stopAll() {
    rec?.stop();
    clip?.stop();
  }

  return {
    async tap() {
      tok++;
      echoRetries = 0;
      if (on) { stopAll(); return; }
      d.stopClip();
      await d.wait(TAP_STOP_WAIT_MS);
      if (!on) void start();
    },
    holdStart() {
      tok++;
      echoRetries = 0;
      holdAt = d.now();
      releasePending = false;
      d.stopClip();
      void start();
    },
    holdEnd() {
      if (releaseAction(d.now() - holdAt) === "keep") return; // too short: keep listening as a tap
      if (rec) { rec.stop(); return; }
      if (clip) { clip.stop(); return; }
      releasePending = true; // mic still opening: stop as soon as it is open
    },
    promptThenListen(prompt: Promise<void>) {
      const my = ++tok;
      void listenAfter(prompt, () => { if (!on) void start(); }, () => my === tok, d.wait);
    },
    cancelPending() { tok++; },
    isOn: () => on,
  };
}
