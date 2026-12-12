// The batch-number mic on the voice screen. Same rules as the medicine mic:
//   - browser recognition first (English, best for letters and digits); when it is unavailable,
//     refused, or gives nothing, record and transcribe (the batch transcriber asks for characters only):
//       * an error such as "service-not-allowed" or "not-allowed" (iPhone home-screen apps),
//       * no words within 8 s of opening (a recogniser that never answers),
//       * an end with no words that the user did not ask for;
//     after a refusal or a silent recogniser, later attempts record straight away;
//   - tap: cut the voice, wait 300 ms, then listen (tap again to stop);
//   - press and hold: cut the voice at once and record while held; release sends it;
//     a hold with under 0.8 s of audio keeps listening as a normal tap;
//   - the app's own prompt is never read as a batch number: listen once more quietly, then fail.
//     A transcript that reads as a batch number is never the prompt (no prompt contains one);
//   - a failure is reported (the screen shows the error card: retry, or type it).
// The batch rules themselves (exact batch only, never guess) stay in spokenBatch.ts.
import { browserFailed } from "./speech";
import { extractSpokenBatch } from "./spokenBatch";
import { isOwnPrompt, listenAfter, releaseAction, voiceTrace, TAP_STOP_WAIT_MS, CLIP_GAP_MS } from "./voiceFlow";

/** Browser recognition with no words this long after it opened is given up: record instead.
 *  Also the longest we wait for its end after the last words (then the words heard so far are used). */
export const BROWSER_NO_RESULT_MS = 8000;

/** Browser recognition errors after which the batch mic records instead: the browser cannot recognise
 *  here (browserFailed), or it was refused ("not-allowed" in iPhone home-screen apps, "audio-capture",
 *  "aborted"). If the microphone itself is blocked, recording fails too and the error card shows. */
export function batchFallsBack(err?: string): boolean {
  return !!err && (browserFailed(err) || err === "not-allowed" || err === "audio-capture" || err === "aborted");
}

export interface BatchMicDeps {
  /** Browser recognition is used first (false: record from the start, e.g. regional languages). Read at each start. */
  browser(): boolean;
  /** Recording is possible on this device. */
  canRecord(): boolean;
  stopClip(): void;
  wait(ms: number): Promise<void>;
  now(): number;
  /** Runs fn after ms; returns a cancel function. Default: setTimeout. */
  after?(ms: number, fn: () => void): () => void;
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

const defaultAfter = (ms: number, fn: () => void) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export function createBatchMic(d: BatchMicDeps): BatchMic {
  const after = d.after ?? defaultAfter;
  let on = false;
  let rec: { stop(): void } | null = null;
  let clip: { stop(): void } | null = null;
  let releasePending = false;
  let holdAt = 0;
  let echoRetries = 0;
  let tok = 0;
  /** Browser recognition was refused or never answered here: record from now on. */
  let browserBroken = false;
  /** The user ended this listen (tap to stop, or released a hold). */
  let userStopped = false;

  const finishOn = () => { on = false; d.onBusy(false); };

  function handle(text: string) {
    const heard = text.trim();
    if (!heard) { voiceTrace("batch-empty"); finishOn(); d.onFail(); return; }
    // A transcript that reads as a batch number is the user's, never the app's own prompt.
    const read = extractSpokenBatch(heard, false).status;
    const readsAsBatch = read === "ok" || read === "ambiguous";
    const echo = !readsAsBatch && isOwnPrompt(heard, d.prompts());
    voiceTrace("batch-echo-guard", { heard, echo, readsAsBatch });
    if (echo) {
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
    voiceTrace("batch-record-start");
    if (!d.canRecord()) { finishOn(); d.onFail(); return; }
    const r = await d.record(async (blob, err) => {
      clip = null;
      voiceTrace("batch-record-done", { err, bytes: blob?.size ?? 0 });
      if (err || !blob) { finishOn(); d.onFail(); return; }
      let text = "";
      try { text = await d.transcribe(blob); } catch (e) { voiceTrace("batch-transcribe-failed", { error: String(e) }); finishOn(); d.onFail(); return; }
      voiceTrace("batch-transcribed", { text });
      handle(text);
    });
    clip = r;
    if (!r) { finishOn(); d.onFail(); return; }
    if (releasePending) { releasePending = false; r.stop(); }
  }

  /** Browser recognition gave nothing usable: record and transcribe instead (or fail when recording is impossible). */
  function toRecord(why: string, sticky: boolean) {
    if (sticky) browserBroken = true;
    voiceTrace("batch-fallback-record", { why, sticky });
    if (!d.canRecord()) { finishOn(); d.onFail(); return; }
    void startRecord();
  }

  async function startBrowser() {
    voiceTrace("batch-browser-start");
    let words = "";
    let settled = false;
    let cancelWatch = () => {};
    // Exactly one outcome per listen: its end, or the watchdog. Whatever comes later is ignored.
    const settle = () => {
      if (settled) return false;
      settled = true;
      cancelWatch();
      rec = null;
      return true;
    };
    // No words within 8 s of opening, or no end within 8 s of the last words.
    const arm = () => {
      cancelWatch();
      cancelWatch = after(BROWSER_NO_RESULT_MS, () => {
        const live = rec;
        if (!settle()) return;
        live?.stop();
        if (words.trim()) { voiceTrace("batch-browser-no-end", { words }); handle(words); return; }
        toRecord("no-result-8s", true);
      });
    };
    arm();
    const r = await d.listen((t) => {
      if (settled || !t.trim()) return;
      words = t;
      arm();
    }, (final, err) => {
      voiceTrace("batch-browser-end", { final, err, userStopped });
      if (!settle()) return;
      if (final) { handle(final); return; }
      if (batchFallsBack(err)) { toRecord(err ?? "", true); return; }
      if (!userStopped) { toRecord(err ?? "no-result", false); return; } // ended with no words, unasked
      finishOn();
      d.onFail();
    });
    if (settled) return; // already ended (e.g. it could not start): handled above
    if (!r) { settle(); toRecord("no-recogniser", true); return; }
    rec = r;
    if (releasePending) { releasePending = false; userStopped = true; r.stop(); }
  }

  async function start() {
    if (on) return;
    on = true;
    d.onBusy(true);
    releasePending = false;
    userStopped = false;
    if (d.browser() && !browserBroken) await startBrowser();
    else await startRecord();
  }

  function stopAll() {
    userStopped = true;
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
      userStopped = true;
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
