// First start: shield logo, "नमस्ते / Welcome", big language tiles (each in its
// own script) and the optional "What should we call you?" field.
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Globe, WifiOff } from "lucide-react";
import { useApp } from "../state";
import { LogoMark } from "./Logo";
import { HomeScene } from "./HomeScene";
import { Button, cx, inputCls } from "./ui";
import { NAME_SUGGEST, getNickname, languageTiles, setNickname } from "../lib/profile";

export const NAME_TXT = {
  q: { hi: "आपको क्या कहकर बुलाएँ?", en: "What should we call you?" },
  opt: { hi: "ज़रूरी नहीं", en: "Optional" },
};
const TXT = {
  pick: { hi: "अपनी भाषा चुनें", en: "Choose your language" },
  offline: { hi: "बिना इंटरनेट भी", en: "Works offline" },
  online: { hi: "इंटरनेट के साथ", en: "Online" },
  soon: { hi: "जल्द आ रहा है (ऑनलाइन)", en: "Coming soon (online)" },
  next: { hi: "आगे बढ़ें", en: "Continue" },
  change: { hi: "भाषा बाद में सेटिंग में बदल सकते हैं।", en: "You can change this later in Settings." },
};

/** Language tiles: Hindi and English on; regional ones on only when the manifest says so. */
export function LanguageTiles({ onPicked }: { onPicked?: () => void }) {
  const { uiLang, setUiLang, regionalAvailable, lang } = useApp();
  const tiles = languageTiles(regionalAvailable);
  return (
    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={TXT.pick[lang]} data-testid="lang-picker">
      {tiles.map((t, idx) => {
        const on = uiLang === t.lang;
        const active = t.active || on; // a language picked earlier stays selectable offline
        return (
          <button key={t.lang} role="radio" aria-checked={on} disabled={!active} lang={t.lang} translate="no"
            onClick={() => { setUiLang(t.lang); onPicked?.(); }} data-testid={`lang-${t.lang}`} data-ready={active ? "1" : "0"}
            className={cx(
              "relative flex min-h-[84px] flex-col items-start justify-center rounded-[24px] border-[1.5px] px-4 py-3 text-left",
              on ? "border-ink bg-ink text-white" : "border-edge text-ink hover:bg-sand",
              !active && "cursor-not-allowed border-dashed hover:bg-transparent",
              // An odd count leaves one tile alone in the last row: that tile spans both columns.
              tiles.length % 2 === 1 && idx === tiles.length - 1 && "col-span-2",
            )}>
            <span className={cx("pr-6 text-[24px] font-bold leading-tight", !active && "text-muted")}>{t.native}</span>
            <span className={cx("mt-1 flex items-start gap-1.5 text-[18px] leading-snug", on ? "text-white" : "text-muted")}>
              {t.note === "offline" ? <><WifiOff size={16} className="mt-1 shrink-0" aria-hidden /> <span>{TXT.offline[lang]}</span></> : t.note === "online" ? <><Globe size={16} className="mt-1 shrink-0" aria-hidden /> <span>{TXT.online[lang]}</span></> : <><Globe size={16} className="mt-1 shrink-0" aria-hidden /> <span>{TXT.soon[lang]}</span></>}
            </span>
            {on && <Check size={22} className="absolute right-3 top-3" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** Optional name field with quick picks (माँ, पापा...). */
export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { lang } = useApp();
  return (
    <div>
      <label htmlFor="nickname" className="mb-2 flex flex-wrap items-baseline gap-x-2 text-[20px] font-semibold text-ink">
        {NAME_TXT.q[lang]} <span className="text-[18px] font-normal text-muted">{NAME_TXT.opt[lang]}</span>
      </label>
      <input id="nickname" className={inputCls} value={value} maxLength={30} onChange={(e) => onChange(e.target.value)} placeholder={lang === "hi" ? "जैसे माँ" : "e.g. Maa"} data-testid="nickname-input" />
      <div className="mt-2 flex flex-wrap gap-2">
        {NAME_SUGGEST[lang].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} className={cx("min-h-12 rounded-full border-[1.5px] px-5 text-[19px] font-semibold", value === n ? "border-ink bg-ink text-white" : "border-edge text-ink hover:bg-sand")}>{n}</button>
        ))}
      </div>
    </div>
  );
}

export function Welcome({ onDone }: { onDone: () => void }) {
  const { lang } = useApp();
  const [name, setName] = useState(getNickname);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-paper" role="dialog" aria-modal="true" aria-labelledby="welcome-title" data-testid="welcome">
      <div className="mx-auto max-w-[440px]">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
          <HomeScene className="h-[30dvh] max-h-[300px] min-h-[190px] w-full" />
        </motion.div>
        <div className="px-6 pb-10">
          <div className="flex items-center gap-3 pt-5">
            <LogoMark size={52} />
            <p className="font-serif text-[23px] leading-tight text-ink"><span lang="hi">दवा कवच</span><span className="block text-[19px] text-muted">DawaShield</span></p>
          </div>
          <h1 id="welcome-title" className="display mt-4 text-ink"><span lang="hi">नमस्ते</span> <span className="text-muted">/</span> Welcome</h1>
          <h2 className="mb-3 mt-5 text-[20px] font-semibold text-ink">
            {lang === "hi" ? "अपनी भाषा चुनें" : "Choose your language"}
            <span className="block text-[18px] font-normal text-muted">{lang === "hi" ? "Choose language" : "भाषा चुनें"}</span>
          </h2>
          <LanguageTiles />
          <p className="mt-3 text-[18px] leading-snug text-muted">{TXT.change[lang]}</p>
          <div className="mt-6 border-t border-line pt-6">
            <NameField value={name} onChange={setName} />
          </div>
          <Button full className="mt-6" icon={<ArrowRight size={22} />} onClick={() => { setNickname(name); onDone(); }} data-testid="welcome-next">{TXT.next[lang]}</Button>
        </div>
      </div>
    </div>
  );
}
