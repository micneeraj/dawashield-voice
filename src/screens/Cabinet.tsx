import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertOctagon, CalendarClock, CheckCircle2, ChevronRight, Plus, RefreshCw, Trash2, Info } from "lucide-react";
import { shownCheck } from "../lib/freshness";
import { useApp } from "../state";
import { Button, Disclaimer, LevelPill, Page, cx } from "../components/ui";
import { EmptyShelf } from "../components/HomeScene";
import { db, type CabinetItem } from "../lib/db";
import { expiryStatus, formatExpiry } from "../lib/expiry";
import { recheckCabinet } from "../lib/sync";
import { dateLabel, monthLabel } from "../lib/format";
import { cabinetSummary } from "../lib/cabinet";
import { DISPOSAL, EXPIRY, OFFICIAL, NO_DATA, RESULT } from "../content/messages";
import { useRunCheck } from "../useCheck";
import { syncMeds } from "../lib/cloud";
import { PushOffer } from "../components/PushOffer";

const TXT = {
  allClear: { hi: (m: string) => `${m} तक के CDSCO डेटा से जाँचा: सब ठीक, कोई चेतावनी नहीं`, en: (m: string) => `Last checked against CDSCO data up to ${m}: all clear` },
  flaggedSince: { hi: (n: number) => `पिछली जाँच के बाद ${n} दवा पर चेतावनी आई`, en: (n: number) => `${n} medicine${n > 1 ? "s" : ""} flagged since your last check` },
  flagged: { hi: (n: number) => `${n} दवा पर सरकारी चेतावनी है`, en: (n: number) => `${n} medicine${n > 1 ? "s" : ""} flagged by a CDSCO alert` },
  quality: { hi: "गुणवत्ता चेतावनियाँ", en: "Quality alerts" },
  qualitySub: { hi: "हर नई CDSCO सूची पर दोबारा जाँच", en: "Re-checked on every new CDSCO list" },
  expiry: { hi: "समाप्ति तिथि याद-दिलाना", en: "Expiry reminders" },
  expirySub: { hi: "जिनकी तारीख़ निकल गई या जल्द निकलेगी", en: "Expired or expiring soon" },
  noExpiry: { hi: "कोई दवा जल्द ख़त्म नहीं हो रही", en: "Nothing expiring soon" },
  emptyTitle: { hi: "दवाएँ एक बार रखिए। हर नई CDSCO सूची आने पर हम उन्हें फिर से जाँचते हैं।", en: "Save medicines once. We re-check them every time CDSCO publishes a new list." },
  emptySub: { hi: "चेतावनी मिलते ही आपको और परिवार को पता चलेगा।", en: "You and your family hear about it as soon as one is flagged." },
  addFirst: { hi: "पहली दवा जोड़ें", en: "Add your first medicine" },
  family: { hi: "परिवार", en: "Family" },
};

export default function Cabinet() {
  const { t, lang, go, dataset, cabinetVersion, bumpCabinet } = useApp();
  const runCheck = useRunCheck();
  const [items, setItems] = useState<CabinetItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { db.cabinet.orderBy("id").reverse().toArray().then((x) => { setItems(x); setLoaded(true); }); }, [cabinetVersion]);

  async function recheck() {
    if (!dataset) return;
    setBusy(true);
    await recheckCabinet(dataset, true);
    bumpCabinet();
    setBusy(false);
  }
  async function remove(id?: number) {
    if (id == null) return;
    await db.cabinet.delete(id);
    void syncMeds(lang);
    bumpCabinet();
  }

  const sum = cabinetSummary(items);
  // Flagged medicines come first: red, then amber, then the rest (newest first within each).
  const rank = (i: CabinetItem) => ({ RED: 0, AMBER: 1, UNREADABLE: 2, GREY: 3 })[shownCheck(i.lastCheck, dataset?.meta).level];
  const sorted = [...items].sort((a, b) => rank(a) - rank(b));
  const anyExpired = items.some((i) => expiryStatus(i.expiry) === "expired");
  const open = (it: CabinetItem) => runCheck({ name: it.name, batch: it.batch, manufacturer: it.manufacturer, expiry: it.expiry, who: it.who }, it.id);

  if (loaded && !items.length) {
    return (
      <Page title={t("cabinet")} onBack={() => go({ name: "home" })}>
        <div className="flex flex-col items-center gap-5 pt-2 text-center">
          <EmptyShelf className="w-full max-w-[300px]" />
          <p className="lead text-ink" data-testid="cabinet-empty">{TXT.emptyTitle[lang]}</p>
          <p className="text-[19px] leading-snug text-muted">{TXT.emptySub[lang]}</p>
          <Button full icon={<Plus size={22} />} onClick={() => go({ name: "type" })} data-testid="add-first">{TXT.addFirst[lang]}</Button>
        </div>
        <Disclaimer className="mt-8 border-t border-line pt-6" />
      </Page>
    );
  }

  const bannerRed = sum.flagged.length > 0;
  const unchecked = !bannerRed && items.some((i) => shownCheck(i.lastCheck, dataset?.meta).reason === "no-data");
  return (
    <Page title={t("cabinet")} onBack={() => go({ name: "home" })}>
      {/* Banner */}
      {items.length > 0 && (
        <div className={cx("mb-5 flex items-start gap-3", bannerRed ? "rounded-[24px] border border-red-line bg-red-soft p-4" : "border-y border-line py-4")} data-testid="cabinet-banner" data-state={bannerRed ? "flagged" : "clear"}>
          {bannerRed ? <AlertOctagon size={28} className="mt-0.5 shrink-0 text-red-ink" /> : unchecked ? <Info size={28} className="mt-0.5 shrink-0 text-muted" /> : <CheckCircle2 size={28} className="mt-0.5 shrink-0 text-muted" />}
          <div>
            <p className={cx("text-[20px] font-bold leading-snug", bannerRed ? "text-red-ink" : "text-ink")}>
              {bannerRed
                ? sum.newlyFlagged.length ? TXT.flaggedSince[lang](sum.newlyFlagged.length) : TXT.flagged[lang](sum.flagged.length)
                : unchecked ? NO_DATA.title[lang] : TXT.allClear[lang](monthLabel(dataset?.meta.latestMonth, lang))}
            </p>
            <p className="mt-1 text-[18px] text-muted">{t("lastChecked")}: {dateLabel(sum.lastCheckAt, lang)}</p>
          </div>
        </div>
      )}

      <div className="mb-6 grid gap-3">
        <Button icon={<Plus size={22} />} onClick={() => go({ name: "type" })}>{t("addMedicine")}</Button>
        <Button variant="secondary" icon={<RefreshCw size={20} className={cx(busy && "animate-spin")} />} onClick={recheck} disabled={!items.length || busy}>{t("recheckAll")}</Button>
      </div>

      {/* Section 1: quality alerts, flagged first */}
      <section data-testid="section-quality">
        <div className="border-t border-line pt-5">
          <h2 className="lead text-ink">{TXT.quality[lang]}</h2>
          <p className="text-[18px] leading-snug text-muted">{TXT.qualitySub[lang]}</p>
        </div>
        <ul className="mt-3">
          {sorted.map((it, i) => {
            const shown = shownCheck(it.lastCheck, dataset?.meta);
            const level = shown.level;
            return (
              <motion.li key={it.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.25 }} className="border-t border-line py-4">
                <button type="button" className="flex w-full items-start gap-3 text-left" onClick={() => open(it)}>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <LevelPill level={level} label={(shown.reason === "no-data" ? NO_DATA : RESULT[level]).word[lang]} />
                      {it.changedAt && (level === "RED" || level === "AMBER") && <span className="rounded-full bg-red-ink px-3 py-0.5 text-[18px] font-bold text-white">{t("changed")}</span>}
                    </span>
                    <span className="mt-2 block text-[23px] font-bold leading-tight [overflow-wrap:anywhere]">{it.name}</span>
                    <span className="block text-[18px] text-muted">{it.who || TXT.family[lang]}</span>
                    <span className="mt-1 block text-[18px] text-muted">{t("batchNo")}: <b className="num text-[21px] text-ink">{it.batch || "—"}</b></span>
                  </span>
                  <ChevronRight className="mt-1 shrink-0 text-muted" />
                </button>
                <button type="button" onClick={() => remove(it.id)} className="mt-2 inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-edge px-4 text-[18px] font-medium text-muted hover:bg-sand">
                  <Trash2 size={18} /> {t("remove")}
                </button>
              </motion.li>
            );
          })}
        </ul>
      </section>

      {/* Section 2: expiry reminders, kept apart */}
      <section className="border-t border-line py-6" data-testid="section-expiry">
        <h2 className="lead flex items-start gap-2.5 text-ink"><CalendarClock size={24} className="mt-1 shrink-0 text-muted" aria-hidden />{TXT.expiry[lang]}</h2>
        <p className="text-[18px] leading-snug text-muted">{TXT.expirySub[lang]}</p>
        {sum.expiring.length ? (
          <ul className="mt-3">
            {sum.expiring.map((it) => {
              const exp = expiryStatus(it.expiry);
              return (
                <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3">
                  <span className="min-w-0">
                    <span className="block text-[20px] font-bold [overflow-wrap:anywhere]">{it.name}{it.who ? <span className="font-medium text-muted"> · {it.who}</span> : null}</span>
                    <span className="text-[18px] text-muted">{formatExpiry(it.expiry, lang)}</span>
                  </span>
                  <span className={cx("rounded-full border px-3 text-[18px] font-semibold", exp === "expired" ? "border-ink bg-ink text-white" : "border-ink text-ink")}>{EXPIRY[exp][lang]}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-[19px] text-ink">{TXT.noExpiry[lang]}</p>
        )}
        {anyExpired && (
          <div className="mt-3 border-t border-line pt-4">
            <p className="text-[20px] font-bold text-ink">{t("disposal")}</p>
            <p className="mt-1 text-[19px] leading-snug">{DISPOSAL[lang]}</p>
            <a href={OFFICIAL.disposalUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center text-[19px] font-semibold underline underline-offset-4">CDSCO PDF</a>
          </div>
        )}
      </section>
      {items.length > 0 && <PushOffer />}
      <Disclaimer className="border-t border-line pt-6" />
    </Page>
  );
}
