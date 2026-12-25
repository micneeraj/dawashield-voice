// The top of every result: colour, headline, data freshness right beside it,
// NSQ vs spurious on RED, one-line WHY on AMBER, the GREY company note, and the
// calm "Can't read clearly" state. Every word is pre-written (messages.ts).
import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Camera, ChevronDown, Grid3x3, Info, ShieldAlert } from "lucide-react";
import { useApp, type CheckState } from "../state";
import { Button, LEVEL_STYLE, cx } from "./ui";
import { TopBar } from "./TopBar";
import { RecordCard } from "./RecordCard";
import { BatchKeypad } from "./Keypad";
import { ACTION, AMBER_REASON, AMBER_TITLE, GREY_NOTE, INFO_TOOL, NO_DATA, RED_TYPE, RESULT, actionKey, amberKind, fillNote } from "../content/messages";
import { dateLabel, monthLabel, nextUpdateExpected } from "../lib/format";
import { useRunCheck } from "../useCheck";
import { displayName } from "../lib/displayName";

const L = {
  upTo: { hi: "सरकारी डेटा जाँचा गया", en: "Official data checked up to" },
  next: { hi: "अगला अपडेट अपेक्षित", en: "Next update expected" },
  todo: { hi: "मुझे क्या करना चाहिए?", en: "What should I do?" },
  details: { hi: "विवरण देखें", en: "See details" },
  hide: { hi: "विवरण छिपाएँ", en: "Hide details" },
  otherMed: { hi: "दूसरी दवा का सरकारी रिकॉर्ड (आपकी दवा नहीं)", en: "Official record of the other medicine (not yours)" },
  keypad: { hi: "बटनों से बैच नंबर डालें", en: "Type batch on keypad" },
  retake: { hi: "दोबारा फ़ोटो लें", en: "Retake photo" },
  type: { hi: "प्रकार", en: "Type" },
  retry: { hi: "दोबारा कोशिश करें", en: "Try again" },
};

/** "Official data checked up to <month>" + "Next update expected: <date>", on every result. */
export function FreshnessLine({ className }: { className?: string }) {
  const { lang, dataMeta } = useApp();
  const next = nextUpdateExpected(dataMeta?.latestMonth);
  return (
    <div className={cx("text-[18px] leading-snug", className)} data-testid="result-freshness">
      <p>{L.upTo[lang]}: <b className="whitespace-nowrap" data-testid="result-upto">{monthLabel(dataMeta?.latestMonth, lang)}</b></p>
      {next && <p>{L.next[lang]}: <b className="whitespace-nowrap" data-testid="result-next">{dateLabel(next.toISOString(), lang)}</b></p>}
    </div>
  );
}

/** The first screen of a result, in the result colour: icon and word, one large
 *  sentence, the medicine, then the card with what to do now. Lower-priority
 *  safety lines follow on the cream paper, never hidden. */
export function ResultHeadline({ check, onBack, medicine, action }: { check: CheckState; onBack: () => void; medicine: ReactNode; action: ReactNode }) {
  const { lang } = useApp();
  const { result } = check;
  const level = result.level;
  const s = LEVEL_STYLE[level];
  const Icon = s.icon;
  const msg = result.reason === "no-data" ? NO_DATA : RESULT[level];
  const top = result.records[0];
  const title = level === "AMBER" ? AMBER_TITLE[amberKind(result.reason)][lang] : msg.title[lang];
  const type = level === "RED" && top ? RED_TYPE[top.type] : null;
  const note = level === "GREY" && top && (result.reason === "company-other-medicine" || result.reason === "company-batch-unlisted")
    ? fillNote(GREY_NOTE[result.reason][lang], { medicine: (top.brand || displayName(top.name)).replace(/^\(|\)$/g, ""), month: monthLabel(top.month, lang) })
    : null;
  return (
    <section data-testid="result" data-level={level} data-reason={result.reason}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className={cx("first-screen on-field flex flex-col px-6 pb-4", s.field)}
        data-testid="result-bar"
        aria-live="assertive"
      >
        <TopBar onBack={onBack} />
        <FreshnessLine className="result-date mt-1 border-b border-current/35 pb-2" />
        <div className="result-word-row mt-3 flex items-center gap-3">
          <Icon size={46} strokeWidth={1.8} className="shrink-0" aria-hidden />
          <span className="text-[23px] font-bold leading-tight" data-testid="result-word">{msg.word[lang]}</span>
        </div>
        <h1 className={cx("title result-title mt-2", title.length > 44 && "long")} data-testid={level === "RED" ? "red-exact" : "result-title"}>{title}</h1>
        {level === "GREY" && <p className="result-note mt-2 text-[20px] font-semibold leading-snug" data-testid="result-body">{msg.body[lang]}</p>}
        {medicine}
        <div className="mt-auto pt-3">
          {action}
        </div>
      </motion.div>

      {(level !== "GREY" || note) && (
        <div className="px-6">
          {(level === "RED" || level === "UNREADABLE") && <p className="lead py-6 text-ink" data-testid="result-body">{msg.body[lang]}</p>}
          {level === "AMBER" && AMBER_REASON[result.reason] && <p className="lead py-6 text-ink" data-testid="amber-why">{AMBER_REASON[result.reason][lang]}</p>}
          {type && top && (
            <div className="border-t border-line py-5" data-testid="red-type" data-type={top.type}>
              <p className="text-[18px] text-muted">{L.type[lang]}</p>
              <p className={cx("text-[21px] font-bold leading-snug", top.type === "SPURIOUS" ? "text-red-ink" : "text-ink")}>{type.label[lang]}</p>
              <p className="mt-1 text-[19px] leading-snug">{type.line[lang]}</p>
              {type.extra && <p className="mt-2 flex items-start gap-2 text-[20px] font-bold leading-snug text-red-ink" data-testid="spurious-extra"><ShieldAlert size={22} className="mt-0.5 shrink-0" aria-hidden /> {type.extra[lang]}</p>}
            </div>
          )}
          {note && (
            <p className="flex items-start gap-2.5 pt-6 text-[19px] leading-snug text-ink" data-testid="grey-note">
              <Info size={20} className="mt-1 shrink-0 text-grey-ink" aria-hidden /> {note}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** The one card on the first screen: what to do now, and the one main button. */
export function WhatToDo({ check, children }: { check: CheckState; children?: ReactNode }) {
  const { lang } = useApp();
  const { result } = check;
  const k = actionKey(result.level, result.reason, result.records[0]?.type);
  return (
    <div className="rounded-[28px] bg-surface p-4 text-ink shadow-rest" data-testid="what-to-do" data-action={k}>
      <h2 className="text-[18px] font-semibold text-muted">{L.todo[lang]}</h2>
      <p className="result-action mt-1 text-[22px] font-semibold leading-snug">{ACTION[k][lang]}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

/** GREY company note: the other medicine's record only behind a small "See details" link. */
export function OtherMedicineDetails({ check }: { check: CheckState }) {
  const { lang } = useApp();
  const [open, setOpen] = useState(false);
  const r = check.result.records[0];
  if (!r) return null;
  return (
    <div className="px-6 pt-1">
      <button className="inline-flex min-h-12 items-center gap-2 text-[19px] font-semibold text-ink underline underline-offset-4" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="see-details">
        <ChevronDown size={20} className={cx("transition", open && "rotate-180")} /> {open ? L.hide[lang] : L.details[lang]}
      </button>
      {open && (
        <div className="mt-2" data-testid="other-medicine-record">
          <p className="mb-2 text-[18px] font-semibold text-muted">{L.otherMed[lang]}</p>
          <RecordCard r={r} />
        </div>
      )}
    </div>
  );
}

/** "Can't read clearly": keypad and retake, calm, never GREY. */
export function UnreadableActions({ check }: { check: CheckState }) {
  const { lang, go } = useApp();
  const runCheck = useRunCheck();
  const [keypad, setKeypad] = useState(false);
  if (check.result.reason === "no-data") {
    return <Button full onClick={() => runCheck(check.input)} data-testid="retry-check">{L.retry[lang]}</Button>;
  }
  return (
    <div className="grid gap-3" data-testid="unreadable-actions">
      <Button full icon={<Grid3x3 size={22} />} onClick={() => setKeypad(true)} data-testid="unreadable-keypad">{L.keypad[lang]}</Button>
      <Button full variant="secondary" icon={<Camera size={22} />} onClick={() => go({ name: "photo", prefill: { name: check.input.name } })} data-testid="unreadable-retake">{L.retake[lang]}</Button>
      <BatchKeypad open={keypad} value={check.input.batch ?? ""} onClose={() => setKeypad(false)} onDone={(v) => {
        setKeypad(false);
        if (v) runCheck({ ...check.input, batch: v, unreadable: false, uncertain: false });
      }} />
    </div>
  );
}

/** The information-tool line, shown wherever a result or data claim appears. */
export function InfoToolNote({ className }: { className?: string }) {
  const { lang } = useApp();
  return (
    <p className={cx("flex items-start gap-2.5 text-[18px] leading-snug text-muted", className)} role="note" data-testid="info-tool">
      <Info size={18} className="mt-1 shrink-0" aria-hidden /> {INFO_TOOL[lang]}
    </p>
  );
}
