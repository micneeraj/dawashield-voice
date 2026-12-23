import { useEffect, useState } from "react";
import { MessageCircle, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useApp } from "../state";
import { FamilyPush } from "../components/FamilyPush";
import { Button, Field, Page, inputCls, cx } from "../components/ui";
import { Sheet } from "../components/Sheet";
import { db, type FamilyMember } from "../lib/db";

export default function Family() {
  const { t, go, lang } = useApp();
  const [list, setList] = useState<FamilyMember[]>([]);
  const [open, setOpen] = useState(false);
  const load = () => db.family.toArray().then(setList);
  useEffect(() => { load(); }, []);

  return (
    <Page title={t("family")} onBack={() => go({ name: "home" })}>
      <p className="mb-5 text-[20px] leading-snug text-muted">{t("familyIntro")}</p>
      <div>
        {list.map((m) => (
          <div key={m.id} className="flex items-center gap-3 border-t border-line py-4">
            <span className="grid h-13 w-13 shrink-0 place-items-center rounded-full bg-sand font-serif text-[24px] text-ink">{m.name.slice(0, 1)}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[21px] font-bold [overflow-wrap:anywhere]">{m.name}{m.relation ? <span className="font-medium text-muted"> · {m.relation}</span> : null}</span>
              <span className="num block text-[19px] text-muted">+{m.phone}</span>
              <span className="inline-flex items-center gap-1.5 text-[18px] text-muted"><ShieldCheck size={17} /> {lang === "hi" ? "मंज़ूरी दी" : "Consent given"}</span>
            </span>
            <button onClick={async () => { await db.family.delete(m.id!); load(); }} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-[1.5px] border-edge text-muted hover:bg-sand" aria-label={t("remove")}>
              <Trash2 size={20} />
            </button>
          </div>
        ))}
        {!list.length && (
          <div className="flex flex-col items-center gap-4 pb-2 text-center">
            <MessageCircle size={64} strokeWidth={1.1} className="text-muted" aria-hidden />
            <p className="lead text-ink" data-testid="family-empty">
              {lang === "hi" ? "किसी दवा पर चेतावनी आए, तो आपके बेटे या बेटी को तुरंत पता चल सकता है" : "Your son or daughter can get an alert if a saved medicine is flagged"}
            </p>
            <p className="text-[19px] text-muted">{lang === "hi" ? "WhatsApp पर, सिर्फ़ आपकी मंज़ूरी से।" : "On WhatsApp, only with your consent."}</p>
          </div>
        )}
      </div>
      <Button full className="my-5" icon={<Plus size={22} />} onClick={() => setOpen(true)} data-testid="add-family">{t("addFamily")}</Button>
      <FamilyPush />
      <AddMember open={open} onClose={() => setOpen(false)} onSaved={load} />
    </Page>
  );
}

function AddMember({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { t } = useApp();
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const digits = phone.replace(/\D/g, "");
  const full = digits.length === 10 ? "91" + digits : digits;
  const valid = name.trim() && full.length >= 11 && full.length <= 15 && consent;

  async function save() {
    if (!valid) return;
    await db.family.add({ name: name.trim(), relation: relation.trim() || undefined, phone: full, consentAt: new Date().toISOString() });
    setName(""); setRelation(""); setPhone(""); setConsent(false);
    onSaved();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("addFamily")}>
      <div className="space-y-4">
        <Field label={t("name")}><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={`${t("relation")} · ${t("optional")}`}><input className={inputCls} value={relation} onChange={(e) => setRelation(e.target.value)} /></Field>
        <Field label={t("phone")} hint="+91">
          <input className={cx(inputCls, "num")} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98xxxxxxxx" />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] border-edge bg-surface p-4">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-7 w-7 shrink-0 accent-ink" />
          <span className="text-[19px] leading-snug">{t("consent")}</span>
        </label>
        <Button full disabled={!valid} onClick={save}>{t("save")}</Button>
      </div>
    </Sheet>
  );
}
