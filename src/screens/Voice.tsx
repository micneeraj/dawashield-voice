import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, Grid3x3, Keyboard, Mic, Pill, RotateCcw, Search } from "lucide-react";
import { useApp } from "../state";
import { Button, Card, ErrorCard, Field, Page, SourceChip, Spinner, inputCls, cx } from "../components/ui";
import { MicButton } from "../components/MicButton";
import { BatchKeypad } from "../components/Keypad";
import { initialHearing, listen, recordInstead, speechSupported as browserSpeech, type Listener } from "../lib/speech";
import { record, recordingSupported, type Recording } from "../lib/recorder";
import { transliterateName } from "../lib/indic";
import { isRegional, type AppLang } from "../lib/i18n";
import { candidatesFromSpeech, transcribeAudio, traceStart, traceTake, type AiStep } from "../lib/ai";
import { transliterate } from "../lib/normalize";
import { matchSpoken, matchSpokenRegional, toDevanagari } from "../lib/phonetic";
import { extractRegionalBatch } from "../lib/spokenNumber";
import { getDictionary } from "../lib/dictionary";
import { VOICE } from "../content/messages";
import { speechErrorKey, type ErrorKey } from "../lib/errors";
import { useRunCheck } from "../useCheck";
import { extractSpokenBatch, medicinePhrase, type SpokenBatch } from "../lib/spokenBatch";
import type { Source } from "../lib/types";
import { stopClip } from "../lib/audio";
import { createPressGesture, holdStart, isOwnPrompt, listenAfter, promptTexts, releaseAction, tapStart, voiceTrace, wait, CLIP_GAP_MS, TAP_STOP_WAIT_MS } from "../lib/voiceFlow";
import { createBatchMic, type BatchMic } from "../lib/batchMic";
import { transcribeBatch } from "../lib/ai";
import { NO_MENU } from "../components/MicButton";

type Step = "listen" | "think" | "pick" | "batch";

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
}

export default function Voice() {
  const { t, lang, uiLang, regionalActive, regionalDict, go, dataset, say, afterSpeech, noteAi, online } = useApp();
  // Speech locale: the picked regional language while it is active, else Hindi / English.
  const speechLang = regionalActive ? uiLang : lang;
  // How we hear: browser recognition in every language (regional ones with their own code, ta-IN etc.).
  // It switches to recording + Gemini transcript once, and stays there, when recognition is unavailable
  // or fails (see recordInstead). Recording is also the start where there is no browser recognition
  // (iPhone). Mic is hidden only when neither path exists.
  const [hearing, setHearing] = useState<"browser" | "record">(initialHearing(browserSpeech));
  const hearingRef = useRef(hearing);
  hearingRef.current = hearing;
  const speechSupported = hearing === "browser" || recordingSupported();
  const [processing, setProcessing] = useState(false);
  const [offlineVoice, setOfflineVoice] = useState(false);
  const clipRec = useRef<Recording | null>(null);
  const runCheck = useRunCheck();
  const [step, setStep] = useState<Step>("listen");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [aiSource, setAiSource] = useState<Source | null>(null);
  const [steps, setSteps] = useState<AiStep[]>([]);
  const [notUnderstood, setNotUnderstood] = useState(false);
  const [errKey, setErrKey] = useState<ErrorKey | null>(null);
  const [name, setName] = useState("");
  const [batch, setBatch] = useState("");
  const [batchListening, setBatchListening] = useState(false);
  const [batchHolding, setBatchHolding] = useState(false);
  const [batchError, setBatchError] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const rec = useRef<Listener | null>(null);
  // Batch number heard in the medicine utterance ("Dolo batch 251TTF014"), used on the confirm screen.
  const heardBatch = useRef<SpokenBatch | null>(null);
  // Bumped by every user action and every new prompt: an older "listen after the prompt" is dropped.
  const autoTok = useRef(0);
  const alive = useRef(true);
  // The mic is open (browser recogniser or recorder) and not yet closed.
  const micOn = useRef(false);
  // Echo guard: how many times we have quietly listened again in a row.
  const echoRetries = useRef(0);
  const holdAt = useRef(0);
  // Hold released before the mic had finished opening: stop it as soon as it opens.
  const releasePending = useRef(false);
  const [holding, setHolding] = useState(false);

  /** Every prompt the app can speak in this language (what the mic must never search). */
  const prompts = () => promptTexts(speechLang, regionalDict?.dict.clips);

  /** The mic heard the app's own prompt: never search it. Listen once more, quietly; the second time, stop quietly. */
  function echoed(text: string): boolean {
    if (!isOwnPrompt(text, prompts())) return false;
    if (echoRetries.current < 1) {
      echoRetries.current++;
      const tok = autoTok.current;
      void wait(CLIP_GAP_MS).then(() => { if (alive.current && tok === autoTok.current) void startListening(); });
    } else {
      echoRetries.current = 0;
      setListening(false);
      setNotUnderstood(true);
    }
    return true;
  }

  /** Speak a prompt, then open the mic once it has really finished (plus a short gap). */
  function promptThenListen(clip: string) {
    const tok = ++autoTok.current;
    void listenAfter(say(clip), () => { if (speechSupported) void startListening(); }, () => alive.current && tok === autoTok.current);
  }

  const startListening = async () => {
    if (micOn.current) return;
    micOn.current = true;
    setNotUnderstood(false);
    setErrKey(null);
    setOfflineVoice(false);
    setTranscript("");
    if (hearingRef.current === "record") return startRecording();
    setListening(true);
    const r = await listen(speechLang, (txt) => { if (!isOwnPrompt(txt, prompts())) setTranscript(txt); }, (final, err) => {
      rec.current = null;
      micOn.current = false;
      setListening(false);
      if (final) { if (!echoed(final)) void understand(final); }
      else if (err && recordInstead(speechLang, err) && recordingSupported()) {
        // Browser recognition is unavailable here (or, in a regional language, heard nothing): record and transcribe instead.
        setHearing("record");
        hearingRef.current = "record";
        void startRecording();
      } else if (err) { setErrKey(speechErrorKey(err)); say(VOICE.fallback.clip); }
    });
    rec.current = r;
    if (!r) { micOn.current = false; setListening(false); return; }
    if (releasePending.current) { releasePending.current = false; r.stop(); }
  };

  async function startRecording() {
    if (!navigator.onLine) { micOn.current = false; setOfflineVoice(true); return; }
    setListening(true);
    const r = await record(async (clip, err) => {
      clipRec.current = null;
      micOn.current = false;
      setListening(false);
      if (err) { setErrKey(speechErrorKey(err)); say(VOICE.fallback.clip); return; }
      if (!clip) return;
      if (!navigator.onLine) { setOfflineVoice(true); return; }
      setProcessing(true);
      try {
        const res = await withTimeout(transcribeAudio(clip, speechLang), 60000);
        noteAi(res.source);
        if (!res.value) { setNotUnderstood(true); promptThenListen(VOICE.fallback.clip); return; }
        if (echoed(res.value)) return;
        setTranscript(res.value);
        await understand(res.value, true);
      } catch (e) {
        setErrKey(navigator.onLine ? (String((e as Error)?.message).includes("timeout") ? "timeout" : "aiUnavailable") : "network");
        say(VOICE.fallback.clip);
      } finally {
        setProcessing(false);
      }
    });
    clipRec.current = r;
    if (!r) { micOn.current = false; setListening(false); return; }
    if (releasePending.current) { releasePending.current = false; r.stop(); }
  }

  const stopListening = () => { rec.current?.stop(); clipRec.current?.stop(); };

  // Mic tapped (press under 400 ms): while listening it stops; while idle the voice is cut, then we listen.
  const onTap = () => {
    autoTok.current++;
    echoRetries.current = 0;
    if (listening) { stopListening(); return; }
    if (processing) return;
    void tapStart({ stopClip, startListening: () => { if (alive.current) void startListening(); } });
  };

  // Press-and-hold: cut the voice and listen at once, while held.
  const onHoldStart = () => {
    autoTok.current++;
    echoRetries.current = 0;
    holdAt.current = Date.now();
    releasePending.current = false;
    setHolding(true);
    holdStart({ stopClip, startListening: () => { if (alive.current) void startListening(); } });
  };

  // Released: send what was said. A hold with too little audio keeps listening as a normal tap.
  const onHoldEnd = () => {
    setHolding(false);
    if (releaseAction(Date.now() - holdAt.current) === "keep") return;
    if (rec.current) { rec.current.stop(); return; }
    if (clipRec.current) { clipRec.current.stop(); return; }
    releasePending.current = true; // still opening the mic: stop as soon as it is open
  };

  useEffect(() => {
    // Listen only after the welcome clip has really finished (plus a short gap).
    alive.current = true;
    const tok = ++autoTok.current;
    if (speechSupported) void listenAfter(afterSpeech(), () => void startListening(), () => alive.current && tok === autoTok.current);
    return () => { alive.current = false; rec.current?.stop(); clipRec.current?.cancel(); batchCtl.current?.cancelPending(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function understand(text: string, transcribed = false) {
    echoRetries.current = 0;
    setStep("think");
    heardBatch.current = extractSpokenBatch(text, true);
    // The batch words are not part of the medicine name: match only the phrase before "batch".
    const phrase = medicinePhrase(text);
    const records = dataset?.records ?? [];
    // 1. Rule-based, offline: fuzzy + phonetic match against the medicine dictionary.
    const dict = getDictionary(records);
    // A regional transcript is tried as heard, then as the English words in it ("Dolo 650"). Hindi / English as before.
    const local = (isRegional(speechLang) ? matchSpokenRegional(phrase, dict, 4).matches : matchSpoken(phrase, dict, 4)).map((m) => m.entry.name);
    // 2. Extra, only when available: AI candidates (Nano on device, else Flash in cloud).
    let aiNames: string[] = [];
    if (!transcribed) traceStart(); // keep the transcription step in the trace
    if (online) {
      try {
        const r = await withTimeout(candidatesFromSpeech(phrase), local.length ? 6000 : 12000);
        aiNames = r.value.flatMap((n) => matchSpoken(n, dict, 1).map((m) => m.entry.name));
        setAiSource(r.source);
        noteAi(r.source);
      } catch {
        setAiSource(null);
      }
    }
    setSteps(traceTake());
    const seen = new Set<string>();
    // Names both methods agree on first, then the rule-based list, then AI-only names.
    const agreed = local.filter((n) => aiNames.includes(n));
    const merged = [...agreed, ...local, ...aiNames].filter((n) => {
      const k = n.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 4);
    if (!merged.length) {
      setNotUnderstood(true);
      setStep("listen");
      promptThenListen(VOICE.fallback.clip);
      return;
    }
    setOptions(merged);
    setStep("pick");
    say(VOICE.pickOption.clip);
  }

  /** What was heard and understood, for the result's pipeline strip. */
  const spoken = () => ({
    readSource: aiSource ?? undefined,
    understood: { via: "speech" as const, heard: transcript, items: [{ label: { hi: "दवा", en: "Medicine" }, value: name }] },
    aiSteps: steps,
  });

  /** Go to the confirm screen with the spoken batch as an editable candidate (nothing is checked yet). */
  function toConfirm(medicine: string, sb: SpokenBatch) {
    go({ name: "photo", prefill: { name: medicine, spoken: sb } });
  }

  function pick(n: string) {
    setName(n);
    const sb = heardBatch.current;
    if (sb?.status === "ok" || sb?.status === "ambiguous") { toConfirm(n, sb); return; }
    // Batch words were heard but are incomplete: open manual entry, never guess.
    if (sb?.status === "incomplete") { go({ name: "type", prefill: { name: n } }); return; }
    setStep("batch");
    batchCtl.current?.promptThenListen(say(VOICE.askBatch.clip));
  }

  // Batch mic: browser recognition (English) first, record and transcribe when that is unavailable,
  // refused (iPhone home-screen apps) or silent for 8 s.
  // Same tap / hold / echo rules as the medicine mic (see lib/batchMic.ts). The deps read the latest render.
  const bd = useRef({
    onHeard: (_t: string) => {},
    onFail: () => {},
    prompts: (): string[] => [],
    browser: (): boolean => false,
    lang: (): AppLang => "hi" as AppLang,
    listenLang: (): AppLang => "hi" as AppLang,
  });
  bd.current = {
    onHeard: (text: string) => {
      // Regional languages: digits said in the language, native digits and round numbers are read too.
      const sb = isRegional(speechLang) ? extractRegionalBatch(text) : extractSpokenBatch(text, false);
      voiceTrace("batch-extract", { text, candidate: sb.candidate, status: sb.status });
      if (sb.status === "ok" || sb.status === "ambiguous") { setBatchError(false); toConfirm(name, sb); }
      else if (sb.status === "incomplete") go({ name: "type", prefill: { name } });
      else { setBatch(text.replace(/\s+/g, "").toUpperCase()); setBatchError(true); } // heard, but not a batch: show the error card, keep the text to edit
    },
    onFail: () => setBatchError(true),
    prompts,
    // Browser recognition unless it already failed on this screen (the medicine mic then switched to recording).
    // A regional language always tries it first, in English (batch letters are read in English): the medicine
    // mic having fallen back for ta-IN etc. says nothing about en-IN. batchMic itself falls back once, with no loop.
    browser: () => browserSpeech && (isRegional(speechLang) || hearingRef.current === "browser"),
    lang: () => speechLang,
    listenLang: () => (isRegional(speechLang) ? "en" : speechLang) as AppLang,
  };
  const batchCtl = useRef<BatchMic | null>(null);
  if (!batchCtl.current) {
    batchCtl.current = createBatchMic({
      browser: () => bd.current.browser(),
      canRecord: recordingSupported,
      stopClip,
      wait,
      now: () => Date.now(),
      // Batch letters are read in English: hi / en listen in their own language, a regional language listens in English (en-IN).
      // Gemini, the fallback, is told the app's language.
      listen: (onText, onEnd) => listen(bd.current.listenLang(), onText, onEnd),
      record: (onDone) => record(onDone),
      // A regional batch that falls back to Gemini must not wait for ever (the medicine mic gives up after 60 s too).
      // Hindi / English: no limit, as before.
      transcribe: async (clip) => { const p = transcribeBatch(clip, bd.current.lang()); const r = await (isRegional(bd.current.lang()) ? withTimeout(p, 60000) : p); noteAi(r.source); return r.value; },
      prompts: () => bd.current.prompts(),
      onBusy: (b) => { setBatchListening(b); if (b) setBatchError(false); },
      onHeard: (text) => bd.current.onHeard(text),
      onFail: () => bd.current.onFail(),
    });
  }
  const batchGesture = useRef<ReturnType<typeof createPressGesture> | null>(null);
  if (!batchGesture.current) {
    batchGesture.current = createPressGesture({
      onTap: () => void batchCtl.current?.tap(),
      onHoldStart: () => { setBatchHolding(true); batchCtl.current?.holdStart(); },
      onHoldEnd: () => { setBatchHolding(false); batchCtl.current?.holdEnd(); },
    });
  }

  return (
    <Page title={lang === "hi" ? "बोलकर जाँच" : "Voice check"}>
      <Stepper step={step} />
      <AnimatePresence mode="wait">
        {step === "listen" && (
          <motion.div key="listen" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
            <p className="mt-2 text-center text-[22px] font-semibold text-ink">{VOICE.askName.text[lang]}</p>
            {speechSupported && (
              <MicButton
                listening={listening}
                holding={holding}
                label={listening ? t("listening") : t("tapOrHold")}
                size={150}
                onTap={onTap}
                onHoldStart={onHoldStart}
                onHoldEnd={onHoldEnd}
              />
            )}
            <div className="min-h-[88px] w-full" aria-live="polite">
              {holding && <p className="text-center text-[18px] font-semibold text-brand-700" data-testid="hold-state">{t("recordingRelease")}</p>}
              {!holding && listening && !transcript && <p className="text-center text-[18px] font-medium text-brand-700" data-testid="voice-state">{t("listening")}</p>}
              {speechSupported && !listening && !transcript && !processing && <p className="text-center text-[17px] font-medium text-brand-800" data-testid="mic-hint">{t("holdHint")}</p>}
              {listening && hearing === "record" && !holding && <p className="mt-1 text-center text-[15px] text-muted">{t("recordHint")}</p>}
              {processing && <div data-testid="voice-processing"><Spinner label={t("processingSpeech")} /></div>}
              {offlineVoice && <Card className="px-5 py-4 text-center text-[18px] font-medium text-ink" data-testid="voice-offline">{t("voiceOffline")}</Card>}
              {transcript && (
                <Card className="px-5 py-4 text-center">
                  <p className="text-[14px] font-semibold text-muted">{t("youSaid")}</p>
                  <p className="mt-1 text-[22px] font-medium text-ink" data-testid="transcript">“{transcript}”</p>
                </Card>
              )}
              {notUnderstood && !listening && !processing && !errKey && (
                <ErrorCard k="micNoSpeech" on={{ retry: () => void startListening(), type: () => go({ name: "type" }) }} />
              )}
              {errKey && !listening && speechSupported && (
                <ErrorCard k={errKey} on={{ retry: () => void startListening(), type: () => go({ name: "type" }) }} />
              )}
              {!speechSupported && <ErrorCard k="micUnavailable" on={{ type: () => go({ name: "type" }) }} />}
            </div>
            <div className="mt-4 grid w-full grid-cols-2 gap-3">
              <Button variant="secondary" icon={<Keyboard size={22} />} onClick={() => go({ name: "type" })}>{t("type")}</Button>
              <Button variant="secondary" icon={<Camera size={22} />} onClick={() => go({ name: "photo" })}>{t("photo")}</Button>
            </div>
          </motion.div>
        )}

        {step === "think" && (
          <motion.div key="think" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Card className="mt-2 px-5 py-4 text-center">
              <p className="text-[14px] font-semibold text-muted">{t("youSaid")}</p>
              <p className="mt-1 text-[22px] font-medium">“{transcript}”</p>
            </Card>
            <Spinner label={t("thinking")} />
          </motion.div>
        )}

        {step === "pick" && (
          <motion.div key="pick" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <p className="text-[15px] text-muted">{t("youSaid")}: “{transcript}”</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <h2 className="text-[22px] font-bold text-ink">{VOICE.pickOption.text[lang]}</h2>
              {aiSource ? <SourceChip source={aiSource} /> : <SourceChip source="device" />}
            </div>
            <ul className="mt-3 space-y-3">
              {options.map((o, i) => (
                <motion.li key={o} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                  <button onClick={() => pick(o)} className="flex min-h-[76px] w-full items-center gap-4 rounded-3xl border-2 border-line bg-white px-5 text-left shadow-soft transition hover:border-brand-400 focus-visible:border-brand-500" data-testid="option">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Pill size={24} /></span>
                    <span className="flex-1">
                      <span className="block text-[24px] font-bold leading-tight tracking-tight text-ink" translate="no">{o}</span>
                      {lang === "hi" && !regionalActive && <span className="block text-[18px] font-medium text-brand-800" lang="hi" translate="no">{toDevanagari(o)}</span>}
                      {regionalActive && isRegional(uiLang) && <span className="block text-[18px] font-medium text-brand-800" lang={uiLang} translate="no" data-testid="option-translit">{transliterateName(o, uiLang)}</span>}
                    </span>
                    <Check className="text-brand-300" />
                  </button>
                </motion.li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Button variant="ghost" icon={<RotateCcw size={20} />} onClick={() => { setStep("listen"); promptThenListen(VOICE.askName.clip); }}>{t("sayAgain")}</Button>
              <Button variant="ghost" icon={<Keyboard size={20} />} onClick={() => go({ name: "type", prefill: { name: transcript && latinOr(transcript) } })}>{t("noneOfThese")}</Button>
            </div>
          </motion.div>
        )}

        {step === "batch" && (
          <motion.div key="batch" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Card className="flex items-center gap-3 px-4 py-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Pill size={22} /></span>
              <span className="flex-1">
                <span className="block text-[14px] font-semibold text-muted">{t("understood")}</span>
                <span className="block text-[24px] font-bold leading-tight">{name}</span>
              </span>
              <button className="tap rounded-2xl px-3 text-[15px] font-semibold text-brand-700 hover:bg-brand-50" onClick={() => setStep("pick")}>{lang === "hi" ? "बदलें" : "Change"}</button>
            </Card>
            <p className="mt-5 text-[19px] font-medium leading-snug text-ink">{VOICE.askBatch.text[lang]}</p>
            <form className="mt-4" onSubmit={(e) => { e.preventDefault(); runCheck({ name, batch, ...spoken() }); }}>
              <Field label={t("batchNo")} hint={t("batchHint")}>
                <div className="flex gap-2">
                  <input value={batch} onChange={(e) => setBatch(e.target.value.toUpperCase())} className={cx(inputCls, "num text-[26px] font-bold tracking-wider")} placeholder="B.No." autoCapitalize="characters" autoComplete="off" data-testid="batch-input" />
                  <button
                    type="button"
                    aria-label={t("tapOrHold")}
                    aria-pressed={batchListening}
                    data-testid="batch-mic"
                    onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button !== 0) return; batchGesture.current?.down(batchListening); }}
                    onPointerUp={() => batchGesture.current?.up()}
                    onPointerLeave={() => batchGesture.current?.leave()}
                    onPointerCancel={() => batchGesture.current?.cancel()}
                    onClick={(e) => { if (e.detail === 0) void batchCtl.current?.tap(); }}
                    onContextMenu={(e) => e.preventDefault()}
                    style={NO_MENU}
                    className={cx("tap grid w-16 shrink-0 place-items-center rounded-2xl text-white", batchListening ? "bg-brand-900" : "bg-brand-700")}
                  >
                    <Mic size={26} />
                  </button>
                  <button type="button" onClick={() => setKeypad(true)} aria-label={lang === "hi" ? "बड़े बटन वाला कीपैड" : "Big-button keypad"} className="tap grid w-16 shrink-0 place-items-center rounded-2xl border border-line bg-white text-brand-800 shadow-soft" data-testid="keypad-open">
                    <Grid3x3 size={26} />
                  </button>
                </div>
              </Field>
              {batchHolding && <p className="mt-2 text-center text-[18px] font-semibold text-brand-700" data-testid="batch-hold-state">{t("recordingRelease")}</p>}
              {batchError && !batchListening && !batchHolding && (
                <div className="mt-3">
                  <ErrorCard k="micNoSpeech" on={{ retry: () => void batchCtl.current?.tap(), type: () => setKeypad(true) }} />
                </div>
              )}
              <Button type="submit" full className="mt-4" icon={<Search size={22} />} disabled={!batch.trim()}>{t("check")}</Button>
              <div className="mt-3 grid gap-3">
                <Button type="button" variant="secondary" icon={<Grid3x3 size={22} />} onClick={() => setKeypad(true)} data-testid="cant-find-batch">{lang === "hi" ? "बैच नहीं मिल रहा" : "Can't find batch"}</Button>
                {/* Same path as before the UI fixes: check the medicine name alone, no batch. */}
                <Button type="button" variant="secondary" icon={<Search size={22} />} onClick={() => runCheck({ name, ...spoken() })} data-testid="check-without-batch">{lang === "hi" ? "बैच के बिना जाँचें" : "Check without batch"}</Button>
              </div>
              <Button type="button" variant="secondary" full className="mt-3" icon={<Camera size={22} />} onClick={() => go({ name: "photo", prefill: { name } })}>{t("photo")}</Button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      <BatchKeypad open={keypad} value={batch} onClose={() => setKeypad(false)} onDone={(v) => setBatch(v)} />
    </Page>
  );
}

function latinOr(s: string) {
  return /[ऀ-ॿ]/.test(s) ? transliterate(s) : s;
}

function Stepper({ step }: { step: Step }) {
  const idx = { listen: 0, think: 0, pick: 1, batch: 2 }[step];
  return (
    <div className="mb-4 flex gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className={cx("h-1.5 flex-1 rounded-full transition-colors", i <= idx ? "bg-brand-600" : "bg-line")} />
      ))}
    </div>
  );
}
