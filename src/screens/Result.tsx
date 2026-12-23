import { useEffect, useRef, useState } from "react";
import { BellRing, ChevronDown, Flag, MessageCircle, PackagePlus, RotateCcw, Send, Sparkles, Check } from "lucide-react";
import { motion } from "framer-motion";
import type { ChatSession } from "firebase/ai";
import { useApp } from "../state";
import { Button, Collapse, Disclaimer, ErrorCard, Page, SourceChip, Spinner, cx, inputCls } from "../components/ui";
import { InfoToolNote, OtherMedicineDetails, ResultHeadline, UnreadableActions, WhatToDo } from "../components/ResultHead";
import { recordsAreThisMedicine } from "../lib/match";
import { transliterateName } from "../lib/indic";
import { isRegional } from "../lib/i18n";
import { RecordCard } from "../components/RecordCard";
import { HowMade, RedFacts, WhyPanel } from "../components/ResultParts";
import { CalendarButton, DemoBadge, GreyNextSteps, SourceBlock, WhatItMeans, WrongResultSheet } from "../components/ResultExtras";
import { PushOffer } from "../components/PushOffer";
import { CallButtons } from "../components/Calls";
import { showCallButtons } from "../lib/profile";
import { Sheet } from "../components/Sheet";
import { DISPOSAL, ERRORS, EXPIRY, OFFICIAL, VOICE, familyMessage } from "../content/messages";
import { askChat, explainRecord, startRecordChat } from "../lib/ai";
import { db, type FamilyMember } from "../lib/db";
import { expiryStatus, formatExpiry } from "../lib/expiry";
import { monthLabel, officialLink } from "../lib/format";
import { notify } from "../lib/sync";
import { syncMeds } from "../lib/cloud";
import type { Source } from "../lib/types";

const WHO = { hi: ["माँ", "पापा", "मैं", "दादी", "दादा"], en: ["Maa", "Papa", "Me", "Dadi", "Dada"] };

export default function Result() {
  const { t, lang, uiLang, regionalActive, check, go, dataset, online, say, bumpCabinet } = useApp();
  const [showAll, setShowAll] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [familyOpen, setFamilyOpen] = useState(false);
  const [saved, setSaved] = useState(!!check?.cabinetId);
  const [wrongOpen, setWrongOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const onSaved = () => { setSaved(true); setJustSaved(true); bumpCabinet(); void syncMeds(lang); };

  if (!check) return <Page title="—"><p>{ERRORS.noData[lang]}</p></Page>;
  const { input, result } = check;
  const level = result.level;
  // RED / AMBER records are about this medicine. A GREY company note's record is
  // another medicine: hidden behind "See details", no family alert or report buttons.
  const flagged = level === "RED" || level === "AMBER";
  const thisMed = recordsAreThisMedicine(result);
  const greyNote = level === "GREY" && result.records.length > 0;
  const exp = input.expiry ? expiryStatus(input.expiry) : null;
  const records = showAll ? result.records : result.records.slice(0, 2);

  const saveButton = (variant: "primary" | "secondary") => (
    <Button variant={variant} full icon={saved ? <Check size={22} /> : <PackagePlus size={22} />} onClick={() => !saved && setSaveOpen(true)} disabled={!input.name || level === "UNREADABLE"}>
      {saved ? t("savedToCabinet") : t("saveToCabinet")}
    </Button>
  );

  // What was checked: big text, never spoken.
  const medicine = (
    <div className="mt-3 border-t border-current/35 pt-2">
      {input.demo && <DemoBadge />}
      <p className="sr-only">{t("medicineName")}</p>
      <p className="text-[24px] font-bold leading-tight [overflow-wrap:anywhere]" translate="no">{input.name || "—"}</p>
      {regionalActive && isRegional(uiLang) && input.name && <p className="text-[19px] font-medium" lang={uiLang} translate="no" data-testid="name-translit">{transliterateName(input.name, uiLang)}</p>}
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span className="text-[18px]">{t("batchNo")}</span>
        <span className="num text-[30px] font-bold leading-tight [overflow-wrap:anywhere]" data-testid="checked-batch" translate="no">{input.batch || "—"}</span>
      </p>
      {input.expiry && exp && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[18px]">
          <span>{t("expiry")} <b>{formatExpiry(input.expiry, lang)}</b></span>
          <span className="rounded-full border border-current px-3 font-semibold">{EXPIRY[exp][lang]}</span>
        </p>
      )}
    </div>
  );

  // One main button per result: call the doctor on RED / AMBER, save on GREY.
  const action = (
    <WhatToDo check={check}>
      {level === "UNREADABLE" ? <UnreadableActions check={check} /> : showCallButtons(level) ? <CallButtons kinds={["doctor"]} /> : saveButton("primary")}
    </WhatToDo>
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="pb-4">
      {/* Fixed, pre-written result. Colour is always paired with an icon and a word. */}
      <ResultHeadline check={check} onBack={() => go({ name: "home" })} medicine={medicine} action={action} />
      {greyNote && <OtherMedicineDetails check={check} />}

      <div className="px-6 pt-4">
        {exp === "expired" && (
          <div className="border-t border-line py-5">
            <p className="text-[20px] font-bold leading-snug text-ink">{VOICE.expired.text[lang]}</p>
            <p className="mt-2 text-[19px] leading-snug">{DISPOSAL[lang]}</p>
            <a href={OFFICIAL.disposalUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center text-[19px] font-semibold underline underline-offset-4">CDSCO PDF</a>
          </div>
        )}
        {level === "GREY" && <GreyNextSteps saved={saved} onSave={() => void quickSave(check, dataset?.meta.version ?? "").then(onSaved)} onReport={() => go({ name: "report" })} />}

        {/* Other actions: all outlined. */}
        <div className="grid gap-3 border-t border-line py-6">
          {flagged && showCallButtons(level) && <CallButtons kinds={["family", "chemist"]} />}
          {flagged && (
            <Button variant="secondary" full icon={<MessageCircle size={21} />} onClick={() => setFamilyOpen(true)} data-testid="family-alert">{t("alertFamily")}</Button>
          )}
          {flagged && (
            <Button variant="secondary" full icon={<Flag size={21} />} onClick={() => go({ name: "report" })}>{t("reportIt")}</Button>
          )}
          {flagged && saveButton("secondary")}
          {input.expiry && <CalendarButton name={input.name || input.batch || ""} expiry={input.expiry} who={input.who} />}
          <Button variant="secondary" full icon={<RotateCcw size={21} />} onClick={() => go({ name: "home" })}>{t("checkAnother")}</Button>
        </div>

        {justSaved && <PushOffer />}

        {/* Secondary detail, all closed: facts, official record, explanations, source. */}
        {level === "RED" && result.records[0] && (
          <Collapse title={lang === "hi" ? "विवरण देखें" : "See details"} testId="red-details">
            <RedFacts r={result.records[0]} />
          </Collapse>
        )}
        {thisMed && result.records.length > 0 && (
          <Collapse title={lang === "hi" ? "आधिकारिक रिकॉर्ड और AI व्याख्या" : "Official record and AI explanation"} testId="record-details">
            <section>
              <h3 className="mb-3 text-[20px] font-semibold text-muted">{t("officialRecord")}</h3>
              <div className="space-y-3">
                {records.map((r, i) => (
                  <div key={r.id} className="space-y-3">
                    <RecordCard r={r} />
                    {i === 0 && online && <Explain key={r.id} recordIndex={0} />}
                  </div>
                ))}
              </div>
              {result.records.length > 2 && !showAll && (
                <Button variant="ghost" full className="mt-2" icon={<ChevronDown size={20} />} onClick={() => setShowAll(true)}>
                  +{result.records.length - 2} {t("moreRecords")}
                </Button>
              )}
            </section>
          </Collapse>
        )}
        {level !== "UNREADABLE" && <WhatItMeans check={check} />}
        {level !== "UNREADABLE" && <WhyPanel check={check} />}
        {level !== "UNREADABLE" && <HowMade check={check} />}
        {level !== "UNREADABLE" && <SourceBlock check={check} />}

        <Collapse title={lang === "hi" ? "गलत नतीजा लगे तो" : "Think this result is wrong?"} testId="wrong-details">
          <Button variant="secondary" full icon={<Flag size={21} />} onClick={() => setWrongOpen(true)} data-testid="wrong-result">
            {lang === "hi" ? "गलत नतीजा? बताइए" : "Report a wrong result"}
          </Button>
        </Collapse>

        <InfoToolNote className="border-t border-line pt-6" />
        {!online && <p className="mt-3 text-[18px] font-semibold text-ink">{t("offline")}</p>}
        <Disclaimer className="mt-4" />
      </div>

      <SaveSheet open={saveOpen} onClose={() => setSaveOpen(false)} onSaved={onSaved} />
      <WrongResultSheet open={wrongOpen} onClose={() => setWrongOpen(false)} check={check} />
      <FamilySheet open={familyOpen} onClose={() => setFamilyOpen(false)} onSent={() => say(VOICE.familySent.clip)} />
    </motion.div>
  );
}

/** One-tap save from a result (used under GREY): no questions asked. */
async function quickSave(check: NonNullable<ReturnType<typeof useApp>["check"]>, version: string): Promise<void> {
  const { input, result } = check;
  await db.cabinet.add({
    name: input.name || input.batch || "", batch: input.batch ?? "", manufacturer: input.manufacturer, expiry: input.expiry, who: input.who,
    addedAt: new Date().toISOString(),
    lastCheck: { level: result.level, reason: result.reason, recordIds: result.records.map((r) => r.id), version, at: new Date().toISOString() },
  });
}

/** "Read simple explanation" + follow-up chat. AI output, always labelled. */
function Explain({ recordIndex }: { recordIndex: number }) {
  const { t, lang, check, online, noteAi } = useApp();
  const r = check!.result.records[recordIndex];
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source>("cloud");
  const [chat, setChat] = useState<{ q: string; a: string; source: Source }[]>([]);
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState(false);
  const session = useRef<ChatSession | null>(null);

  useEffect(() => { session.current = null; }, [lang]);

  async function go() {
    setState("busy");
    try {
      const res = await explainRecord(r, lang);
      setText(res.value);
      setSource(res.source);
      noteAi(res.source);
      setState("done");
    } catch {
      setState("error");
    }
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setAsking(true);
    try {
      session.current ??= startRecordChat(r, lang);
      const res = await askChat(session.current, q.trim());
      noteAi(res.source);
      setChat((c) => [...c, { q: q.trim(), a: res.value, source: res.source }]);
      setQ("");
    } catch {
      setChat((c) => [...c, { q: q.trim(), a: ERRORS.aiUnavailable[lang], source: "cloud" }]);
    } finally {
      setAsking(false);
    }
  }

  if (state === "idle") {
    return (
      <Button variant="secondary" full icon={<Sparkles size={21} />} onClick={go} data-testid="explain">
        {t("explain")}
      </Button>
    );
  }
  return (
    <div className="border-t border-line pt-4">
      {state === "busy" && <Spinner label={t("thinking")} />}
      {state === "error" && <ErrorCard k={online ? "aiUnavailable" : "network"} on={{ retry: go }} />}
      {state === "done" && (
        <>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[19px] font-semibold text-ink"><Sparkles size={17} /> {t("explain")}</span>
            <SourceChip source={source} />
          </div>
          {lang === "hi" && source === "device" && <p className="mb-2 text-[18px] text-muted">{ERRORS.explainOfflineHindi.hi}</p>}
          <p className="whitespace-pre-line text-[19px] leading-relaxed text-ink" data-testid="explanation">{text}</p>
          <p className="mt-3 text-[18px] text-muted">{t("aiNote")}</p>

          {online && (
            <div className="mt-4 border-t border-line pt-4">
              {chat.map((c, i) => (
                <div key={i} className="mb-3 space-y-2">
                  <p className="ml-8 rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[19px] text-white">{c.q}</p>
                  <div className="mr-4 rounded-2xl rounded-bl-md bg-sand px-4 py-2.5">
                    <p className="whitespace-pre-line text-[19px] leading-relaxed">{c.a}</p>
                    <div className="mt-1.5"><SourceChip source={c.source} /></div>
                  </div>
                </div>
              ))}
              <form onSubmit={ask} className="flex gap-2">
                <input value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} placeholder={t("askPlaceholder")} aria-label={t("askMore")} />
                <button disabled={asking} className="grid w-16 shrink-0 place-items-center rounded-2xl border-[1.5px] border-edge text-ink disabled:opacity-50" aria-label={t("askMore")}>
                  <Send size={22} />
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SaveSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { t, lang, check, dataset } = useApp();
  const [who, setWho] = useState("");
  const [expiry, setExpiry] = useState(check?.input.expiry ?? "");
  async function save() {
    if (!check) return;
    const { input, result } = check;
    await db.cabinet.add({
      name: input.name ?? "", batch: input.batch ?? "", manufacturer: input.manufacturer, expiry: expiry || undefined, who: who || undefined,
      addedAt: new Date().toISOString(),
      lastCheck: { level: result.level, reason: result.reason, recordIds: result.records.map((r) => r.id), version: dataset?.meta.version ?? "", at: new Date().toISOString() },
    });
    onSaved();
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title={t("saveToCabinet")}>
      <p className="mb-2 text-[19px] font-semibold">{t("forWhom")}</p>
      <div className="flex flex-wrap gap-2">
        {WHO[lang].map((w) => (
          <button key={w} onClick={() => setWho(w)} className={cx("min-h-12 rounded-full border-[1.5px] px-5 text-[19px] font-semibold", who === w ? "border-ink bg-ink text-white" : "border-edge text-ink")}>{w}</button>
        ))}
      </div>
      <input className={cx(inputCls, "mt-3")} value={who} onChange={(e) => setWho(e.target.value)} placeholder={t("name")} aria-label={t("forWhom")} />
      <p className="mb-2 mt-4 text-[19px] font-semibold">{t("expiry")}</p>
      <input className={cx(inputCls, "num")} value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder="MM/YYYY" aria-label={t("expiry")} />
      <Button full className="mt-5" icon={<PackagePlus size={21} />} onClick={save}>{t("save")}</Button>
    </Sheet>
  );
}

function FamilySheet({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent: () => void }) {
  const { t, lang, check, online, go } = useApp();
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [queued, setQueued] = useState<string | null>(null);
  useEffect(() => { if (open) db.family.toArray().then(setMembers); setQueued(null); }, [open]);
  if (!check || (check.result.level !== "RED" && check.result.level !== "AMBER")) return null;
  const r = check.result.records[0];
  const text = familyMessage(lang, {
    level: check.result.level as "RED" | "AMBER",
    who: check.input.who,
    name: check.input.name || r?.name || "",
    batch: check.input.batch || r?.batch || "",
    month: r ? monthLabel(r.month, lang) : "",
    link: r ? officialLink(r).url : OFFICIAL.portalUrl,
  });

  async function send(to: string, phone?: string) {
    const url = `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(text)}`;
    if (!online) {
      await db.queue.add({ url, text, to, createdAt: new Date().toISOString() });
      if ("Notification" in self && Notification.permission === "default") await Notification.requestPermission();
      setQueued(to);
      void notify("DawaShield", t("queued"), "queued");
      return;
    }
    window.open(url, "_blank", "noopener");
    onSent();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("alertFamily")}>
      <p className="mb-2 text-[18px] font-semibold text-muted" data-testid="family-preview-label">
        {lang === "hi" ? "बिल्कुल यही संदेश भेजा जाएगा" : "Exactly this message will be shared"}
      </p>
      <pre className="mb-4 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl border border-line bg-surface p-4 font-sans text-[18px] leading-snug text-ink" data-testid="family-msg">{text}</pre>
      {queued && <p className="mb-3 flex items-start gap-2 rounded-2xl bg-sand px-4 py-3 text-[18px] font-semibold text-ink"><BellRing size={20} /> {queued}: {t("queued")}</p>}
      <p className="mb-2 text-[19px] font-semibold">{t("sendTo")}</p>
      <div className="space-y-2">
        {members.map((m) => (
          <Button key={m.id} full variant="secondary" className="justify-start" icon={<MessageCircle size={21} />} onClick={() => send(m.name, m.phone)}>
            {m.name}{m.relation ? ` · ${m.relation}` : ""}
          </Button>
        ))}
        {!members.length && (
          <Button full variant="secondary" onClick={() => { onClose(); go({ name: "family" }); }}>{t("noFamily")}</Button>
        )}
        <Button full variant="ghost" icon={<Send size={20} />} onClick={() => send(lang === "hi" ? "कोई भी" : "anyone")}>{t("shareAnyone")}</Button>
      </div>
    </Sheet>
  );
}

