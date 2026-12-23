import { useEffect, useState } from "react";
import { Cpu, Database, Info, Languages, Lock, RefreshCw, CheckCircle2, Sparkles, Volume2, WifiOff, HardDriveDownload, ScrollText } from "lucide-react";
import { PushOffer } from "../components/PushOffer";
import { ContactsCard } from "../components/Calls";
import { NameField } from "../components/Welcome";
import { getNickname, setNickname } from "../lib/profile";
import { LanguagePicker } from "../components/Language";
import { useApp } from "../state";
import { Button, LinkRow, Page, cx } from "../components/ui";
import { Facts } from "../components/ui";
import { monthLabel } from "../lib/format";
import { nanoAvailability } from "../lib/ai";
import { nanoText } from "../lib/status";
import { cloudReady } from "../lib/config";

/** Calm, not an error: shown only when this build has no App Check site key. */
function CloudKeyNote({ hi }: { hi: boolean }) {
  if (cloudReady()) return null;
  return (
    <p data-testid="cloud-key-note" className="mb-4 rounded-2xl bg-sand px-4 py-3 text-[18px] leading-snug text-ink">
      {hi
        ? "क्लाउड AI और पुश अलर्ट के लिए सेटअप चाहिए (कुंजी सेट नहीं है)। दवा जाँच फिर भी काम करती है।"
        : "Cloud AI and push alerts need setup (key not set). Checking medicines still works."}
    </p>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-flow-col rounded-full bg-sand p-1" role="radiogroup">
      {options.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}
          className={cx("min-h-14 rounded-full px-4 text-[19px] font-semibold", value === o.v ? "bg-ink text-white" : "text-ink")}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export default function Settings() {
  const { t, lang, voice, setVoice, muted, setMuted, dataset, sync, syncing, online, go } = useApp();
  const [nano, setNano] = useState("…");
  const [nanoImg, setNanoImg] = useState("…");
  const [syncMsg, setSyncMsg] = useState("");
  useEffect(() => { nanoAvailability().then(setNano); nanoAvailability(true).then(setNanoImg); }, []);
  const m = dataset?.meta;
  const [nick, setNick] = useState(getNickname);

  return (
    <Page title={t("settings")} onBack={() => go({ name: "home" })}>
      <CloudKeyNote hi={lang === "hi"} />

      <section className="border-t border-line py-6" data-testid="settings-name">
        <NameField value={nick} onChange={(v) => { setNick(v); setNickname(v); }} />
      </section>
      <section className="border-t border-line py-6">
        <h2 className="lead mb-3 flex items-center gap-2.5 text-ink"><Languages size={23} className="shrink-0 text-muted" aria-hidden /> {t("language")}</h2>
        <LanguagePicker />
      </section>
      <section className="border-t border-line py-6">
        <h2 className="lead mb-3 flex items-center gap-2.5 text-ink"><Volume2 size={23} className="shrink-0 text-muted" aria-hidden /> {t("voice")}</h2>
        <Seg value={muted ? "off" : voice} onChange={(v) => { if (v === "off") setMuted(true); else { setMuted(false); setVoice(v); } }}
          options={[{ v: "female", l: lang === "hi" ? "चालू" : "On" }, { v: "off", l: lang === "hi" ? "बंद" : "Off" }]} />
      </section>

      <ContactsCard />

      {/* Official data on this phone */}
      <section className="border-t border-line py-6">
        <h2 className="lead flex items-center gap-2.5 text-ink"><Database size={23} className="shrink-0 text-muted" aria-hidden />{t("dataset")}</h2>
        <p className="mt-1 inline-flex items-center gap-2 text-[19px] font-semibold text-ink">
          {dataset ? <><CheckCircle2 size={19} /> {t("availableOffline")}</> : t("notOffline")}
        </p>
        {m && (
          <dl className="mt-3" data-testid="dataset-box">
            {[
              [t("records"), m.records.toLocaleString("en-IN") + (m.duplicatesMerged ? (lang === "hi" ? ` (${m.duplicatesMerged} दोहराव मिलाए)` : ` (${m.duplicatesMerged} repeats merged)`) : "")],
              [t("lastSynced"), m.lastSynced],
              [t("coverage"), `${monthLabel(m.earliestMonth, lang)} – ${monthLabel(m.latestMonth, lang)}`],
              ["NSQ / Spurious", `${m.nsq.toLocaleString("en-IN")} / ${m.spurious}`],
              ...(m.gzipBytes ? [[lang === "hi" ? "डाउनलोड का आकार" : "Download size", `${(m.gzipBytes / 1e6).toFixed(1)} MB${m.bytes ? (lang === "hi" ? ` (खुलकर ${(m.bytes / 1e6).toFixed(1)} MB)` : ` (${(m.bytes / 1e6).toFixed(1)} MB unpacked)`) : ""}`]] : []),
              ...(m.lastChecked ? [[lang === "hi" ? "आख़िरी जाँच" : "Last checked", m.lastChecked]] : []),
            ].map(([k, v]) => (
              <div key={k} className="border-t border-line py-3">
                <dt className="text-[18px] text-muted">{k}</dt>
                <dd className="num text-[20px] font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="space-y-3">
          {m && m.statesPendingLatestMonth.length > 0 && (
            <p className="text-[18px] leading-snug text-muted">
              <b className="text-ink">{t("missingStates")} ({monthLabel(m.latestMonth, lang)}):</b> {m.statesPendingLatestMonth.join(", ")}
            </p>
          )}
          <p className="text-[18px] text-muted">{lang === "hi" ? "स्रोत: CDSCO, भारत सरकार" : "Source: CDSCO, Government of India"} · v{m?.version.slice(0, 8)}</p>
          <Button variant="secondary" full disabled={!online || syncing} icon={<RefreshCw size={20} className={cx(syncing && "animate-spin")} />}
            onClick={async () => { const changed = await sync(); setSyncMsg(changed ? "✓" : t("upToDate")); }}>
            {syncMsg || t("syncNow")}
          </Button>
        </div>
      </section>

      <section className="border-t border-line py-6">
        <h2 className="lead flex items-center gap-2.5 text-ink"><Cpu size={23} className="shrink-0 text-muted" aria-hidden />{t("onDeviceAi")}</h2>
        <p className="mt-1 text-[19px] leading-snug text-muted" data-testid="nano-status">{nanoText(nano, nanoImg, lang)}</p>
        <p className="mt-2 text-[19px] leading-snug text-ink">{lang === "hi" ? "दवा का मिलान हमेशा पूरी तरह बिना इंटरनेट इसी फ़ोन पर होता है।" : "Medicine matching always works fully offline on this phone."}</p>
      </section>
      <section className="border-t border-line py-6">
        <h2 className="lead mb-3 flex items-center gap-2.5 text-ink"><WifiOff size={23} className="shrink-0 text-muted" aria-hidden />{lang === "hi" ? "बिना इंटरनेट क्या चलता है" : "What works offline"}</h2>
        <Facts nano={nano} />
      </section>

      <PushOffer settings />
      <p className="flex items-start gap-2.5 pb-6 text-[18px] leading-snug text-muted"><HardDriveDownload size={19} className="mt-1 shrink-0" aria-hidden /> {lang === "hi" ? "सूचना नहीं चाहिए? हर दवा पर 'कैलेंडर में जोड़ें' भी है।" : "Prefer no notifications? Every medicine also has 'Add expiry to my calendar'."}</p>

      <nav>
        {([["how", Cpu, lang === "hi" ? "यह कैसे काम करता है" : "How it works"], ["transparency", ScrollText, lang === "hi" ? "पारदर्शिता: आँकड़े और सीमाएँ" : "Transparency: numbers and limits"], ["why", Sparkles, lang === "hi" ? "दवा कवच क्यों" : "Why DawaShield"]] as const).map(([k, Icon, label]) => (
          <LinkRow key={k} icon={<Icon size={23} />} onClick={() => go({ name: k })}>{label}</LinkRow>
        ))}
        {([["privacy", Lock], ["about", Info]] as const).map(([k, Icon]) => (
          <LinkRow key={k} icon={<Icon size={23} />} onClick={() => go({ name: k })}>{t(k)}</LinkRow>
        ))}
      </nav>
    </Page>
  );
}
