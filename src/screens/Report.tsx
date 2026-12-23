import { useState } from "react";
import { Copy, ExternalLink, Mail, Phone, Check } from "lucide-react";
import { useApp } from "../state";
import { Button, Card, Disclaimer, Page } from "../components/ui";
import { OFFICIAL, complaintMessage } from "../content/messages";
import { monthLabel } from "../lib/format";

export default function Report() {
  const { t, lang, check } = useApp();
  const [copied, setCopied] = useState(false);
  const r = check?.result.records[0];
  const text = complaintMessage(lang, {
    name: check?.input.name || r?.name || "",
    batch: check?.input.batch || r?.batch || "",
    manufacturer: check?.input.manufacturer || r?.manufacturerName,
    expiry: check?.input.expiry,
    level: check?.result.level ?? "",
    month: r ? `${monthLabel(r.month, lang)} (${r.type})` : undefined,
  });
  const row = "flex min-h-16 items-center gap-4 border-b border-line py-3";
  const link = "inline-flex min-h-12 items-center gap-2 text-[19px] font-semibold underline underline-offset-4";
  const subject = lang === "hi" ? "संदिग्ध दवा की सूचना" : "Reporting a suspected medicine";

  return (
    <Page title={t("reportTitle")}>
      <p className="mb-4 text-[20px] leading-snug text-muted">{t("reportIntro")}</p>
      <Card className="p-5">
        <pre className="whitespace-pre-wrap font-sans text-[19px] leading-relaxed text-ink [overflow-wrap:anywhere]">{text}</pre>
      </Card>
      <Button full className="mb-6 mt-4" icon={copied ? <Check size={20} /> : <Copy size={20} />}
        onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* ignore */ } }}>
        {copied ? t("copied") : t("copy")}
      </Button>

      <h2 className="lead mb-1 border-t border-line pt-5">CDSCO</h2>
      <a href={`mailto:${OFFICIAL.cdscoEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`} className={row}>
        <Mail size={24} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1"><b className="block text-[20px]">{t("emailCdsco")}</b><span className="text-[18px] text-muted [overflow-wrap:anywhere]">{OFFICIAL.cdscoEmail}</span></span>
      </a>
      <a href={`tel:${OFFICIAL.cdscoTollFree.replace(/\s/g, "")}`} className={row}>
        <Phone size={24} className="shrink-0 text-muted" />
        <span className="flex-1"><b className="block text-[20px]">{t("callCdsco")}</b><span className="num text-[19px] text-muted">{OFFICIAL.cdscoTollFree}</span></span>
      </a>
      <a href={OFFICIAL.cdscoContactUrl} target="_blank" rel="noreferrer" className={link}>
        cdsco.gov.in <ExternalLink size={17} />
      </a>

      <h2 className="lead mb-1 mt-4 border-t border-line pt-5">{t("pvpi")}</h2>
      <a href={`tel:${OFFICIAL.pvpiHelpline.replace(/\s/g, "")}`} className={row}>
        <Phone size={24} className="shrink-0 text-muted" />
        <span className="flex-1"><b className="block text-[20px]">{t("pvpiCall")}</b><span className="num text-[19px] text-muted">{OFFICIAL.pvpiHelpline} · {lang === "hi" ? "कार्य दिवस, 9–5:30" : "working days, 9–5:30"}</span></span>
      </a>
      <a href={OFFICIAL.pvpiUrl} target="_blank" rel="noreferrer" className={link}>
        ipc.gov.in/PvPI <ExternalLink size={17} />
      </a>
      <Disclaimer className="mt-4 border-t border-line pt-5" />
    </Page>
  );
}
