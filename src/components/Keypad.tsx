import { useEffect, useState } from "react";
import { Check, Delete } from "lucide-react";
import { useApp } from "../state";
import { Sheet } from "./Sheet";
import { cx } from "./ui";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const TXT = {
  title: { hi: "बैच नंबर डालिए", en: "Enter batch number" },
  hint: { hi: "पत्ते पर B.No. या Batch के आगे जो लिखा है, वही दबाइए", en: "Tap what is printed after B.No. or Batch on the strip" },
  digits: { hi: "123", en: "123" },
  letters: { hi: "ABC", en: "ABC" },
  done: { hi: "हो गया", en: "Done" },
  clear: { hi: "सब मिटाएँ", en: "Clear" },
};

/** Big-button keypad for batch numbers: one-tap fallback when typing or the photo fails. */
export function BatchKeypad({ open, value, onClose, onDone }: { open: boolean; value: string; onClose: () => void; onDone: (v: string) => void }) {
  const { lang } = useApp();
  const [v, setV] = useState(value);
  const [abc, setAbc] = useState(false);
  useEffect(() => { if (open) setV(value); }, [open, value]);
  const keys = abc ? LETTERS : DIGITS;
  const press = (k: string) => setV((x) => (x + k).slice(0, 20));
  return (
    <Sheet open={open} onClose={onClose} title={TXT.title[lang]}>
      <p className="mb-3 text-[18px] leading-snug text-muted">{TXT.hint[lang]}</p>
      <div className="num mb-3 flex min-h-[68px] items-center justify-center rounded-2xl border-[1.5px] border-ink bg-surface px-4 text-[34px] font-bold tracking-[0.12em] text-ink" data-testid="keypad-display" aria-live="polite">
        {v || <span className="block h-1 w-14 rounded-full bg-line" aria-hidden />}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2" role="tablist">
        {([false, true] as const).map((isAbc) => (
          <button key={String(isAbc)} role="tab" aria-selected={abc === isAbc} onClick={() => setAbc(isAbc)}
            className={cx("min-h-12 rounded-full text-[19px] font-bold", abc === isAbc ? "bg-ink text-white" : "bg-sand text-ink")}>
            {isAbc ? TXT.letters[lang] : TXT.digits[lang]}
          </button>
        ))}
      </div>
      <div className={cx("grid gap-2", abc ? "grid-cols-6" : "grid-cols-3")} data-testid="keypad">
        {keys.map((k) => (
          <button key={k} onClick={() => press(k)} className={cx("num rounded-2xl border border-line bg-surface font-bold text-ink active:scale-95 active:bg-sand", abc ? "min-h-14 text-[22px]" : "min-h-16 text-[28px]", !abc && k === "0" && "col-start-2")}>
            {k}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button onClick={() => setV("")} className="min-h-16 rounded-full border-[1.5px] border-edge text-[19px] font-semibold text-ink">{TXT.clear[lang]}</button>
        <button onClick={() => setV((x) => x.slice(0, -1))} aria-label={lang === "hi" ? "आखिरी अक्षर मिटाएँ" : "Delete last character"} className="grid min-h-16 place-items-center rounded-full border-[1.5px] border-edge text-ink"><Delete size={26} /></button>
        <button onClick={() => { onDone(v); onClose(); }} className="inline-flex min-h-16 items-center justify-center gap-1.5 rounded-full bg-cta text-[21px] font-semibold text-white" data-testid="keypad-done">
          <Check size={22} /> {TXT.done[lang]}
        </button>
      </div>
    </Sheet>
  );
}
