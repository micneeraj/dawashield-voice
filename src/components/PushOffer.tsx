import { useEffect, useState } from "react";
import { BellRing, BellOff, Check, ShieldCheck } from "lucide-react";
import { useApp } from "../state";
import { Button, cx } from "./ui";
import { disablePush, enablePush, pushEnabled, pushSupported } from "../lib/cloud";

export const PUSH_TXT = {
  title: { hi: "ऐप बंद हो तब भी ख़बर पाएँ?", en: "Get alerts even when the app is closed?" },
  body: {
    hi: "रोज़ नई सरकारी सूची से आपकी सहेजी दवाएँ जाँची जाएँगी। कोई बैच चेतावनी में आया, या दवा की तारीख़ 5 दिन में ख़त्म होने वाली हो, तो आपके फ़ोन पर सूचना आएगी।",
    en: "Every day your saved medicines are re-checked against the new official list. If a batch is flagged, or a medicine expires in 5 days, you get a notification on this phone.",
  },
  stored: {
    hi: "इसके लिए हमारे सर्वर पर सिर्फ़ यह रखा जाता है: सूचना भेजने का कोड, भाषा, और हर दवा का बैच नंबर, कंपनी और समाप्ति महीना। आपका नाम, फ़ोन नंबर, बीमारी या दवा किसके लिए है, यह कभी नहीं। आप कभी भी बंद कर सकते हैं, तब यह सब मिटा दिया जाता है।",
    en: "For this, our server keeps only: a notification code, your language, and for each medicine its batch number, company and expiry month. Never your name, phone number, illness or who the medicine is for. Turn it off any time and all of it is deleted.",
  },
  yes: { hi: "हाँ, सूचना भेजें", en: "Yes, alert me" },
  no: { hi: "अभी नहीं", en: "Not now" },
  on: { hi: "सूचनाएँ चालू हैं", en: "Alerts are on" },
  off: { hi: "सूचनाएँ बंद करें और डेटा मिटाएँ", en: "Turn off alerts and delete data" },
  denied: { hi: "सूचना की इजाज़त नहीं मिली। आप 'कैलेंडर में जोड़ें' से तारीख़ याद रख सकते हैं।", en: "Notifications were blocked. You can still use 'Add expiry to my calendar'." },
  unsupported: { hi: "यह ब्राउज़र सूचनाएँ नहीं भेज सकता। 'कैलेंडर में जोड़ें' इस्तेमाल कीजिए।", en: "This browser can't receive notifications. Use 'Add expiry to my calendar' instead." },
  error: { hi: "अभी चालू नहीं हो सका। इंटरनेट से जुड़कर फिर कोशिश कीजिए।", en: "Couldn't turn on right now. Connect to the internet and try again." },
};

/** Opt-in only, with clear consent. Shown after saving a medicine and in Settings. */
export function PushOffer({ className, settings }: { className?: string; settings?: boolean }) {
  const { lang, online } = useApp();
  const [on, setOn] = useState(pushEnabled());
  const [hidden, setHidden] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => { pushSupported().then(setSupported); }, []);
  if (hidden || (!settings && on)) return null;

  async function turnOn() {
    setBusy(true);
    const r = await enablePush(lang);
    setBusy(false);
    if (r === "ok") { setOn(true); setMsg(null); }
    else setMsg(PUSH_TXT[r][lang]);
  }
  async function turnOff() {
    setBusy(true);
    await disablePush();
    setBusy(false);
    setOn(false);
  }

  return (
    <section className={cx("border-t border-line py-6", className)}>
      <div className="flex items-start gap-3" data-testid="push-offer">
        <BellRing size={28} strokeWidth={1.7} className="mt-1 shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="lead text-ink">{on ? PUSH_TXT.on[lang] : PUSH_TXT.title[lang]}</h2>
          <p className="mt-1 text-[19px] leading-snug text-ink">{PUSH_TXT.body[lang]}</p>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2.5 text-[18px] leading-snug text-muted" data-testid="push-consent">
        <ShieldCheck size={19} className="mt-1 shrink-0" aria-hidden /> {PUSH_TXT.stored[lang]}
      </p>
      {supported === false && <p className="mt-3 text-[18px] font-semibold text-ink">{PUSH_TXT.unsupported[lang]}</p>}
      {msg && <p className="mt-3 text-[18px] font-semibold text-ink" role="alert">{msg}</p>}
      <div className="mt-4 grid gap-3">
        {on ? (
          <Button variant="secondary" icon={<BellOff size={20} />} disabled={busy} onClick={turnOff} data-testid="push-off">{PUSH_TXT.off[lang]}</Button>
        ) : (
          <>
            <Button variant="secondary" icon={busy ? undefined : <Check size={20} />} disabled={busy || !online || supported === false} onClick={turnOn} data-testid="push-yes">{PUSH_TXT.yes[lang]}</Button>
            {!settings && <Button variant="ghost" onClick={() => setHidden(true)}>{PUSH_TXT.no[lang]}</Button>}
          </>
        )}
      </div>
    </section>
  );
}
