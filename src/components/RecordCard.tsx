import { BadgeCheck, ExternalLink, FileText } from "lucide-react";
import { useApp } from "../state";
import { Card, cx } from "./ui";
import { monthLabel, officialLink } from "../lib/format";
import { NSQ_NOTE, SPURIOUS_NOTE } from "../content/messages";
import type { AlertRecord } from "../lib/types";
import { ListedNote } from "./ResultParts";
import { displayName } from "../lib/displayName";

function Row({ label, value, big, mono }: { label: string; value?: string; big?: boolean; mono?: boolean }) {
  if (!value) return null;
  return (
    <div className="border-t border-line py-3 first:border-t-0 first:pt-0">
      <dt className="text-[18px] text-muted">{label}</dt>
      <dd translate="no" className={cx("mt-0.5 text-ink", big ? "text-[22px] font-bold" : "text-[19px]", mono && "num")}>{value}</dd>
    </div>
  );
}

/** The full government record behind a result. */
export function RecordCard({ r }: { r: AlertRecord }) {
  const { t, lang } = useApp();
  const spurious = r.type === "SPURIOUS";
  return (
    <Card className="p-5" >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className={cx("rounded-full px-3 py-1 text-[18px] font-bold", spurious ? "bg-red-ink text-white" : "bg-ink text-white")}>
          {spurious ? (lang === "hi" ? "नकली (SPURIOUS)" : "SPURIOUS") : (lang === "hi" ? "मानक से कम (NSQ)" : "NSQ")}
        </span>
        {r.status === "verified" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-edge px-3 py-1 text-[18px] font-semibold text-ink">
            <BadgeCheck size={15} /> {t("verified")}
          </span>
        )}
      </div>
      <p className="mb-4 text-[18px] leading-snug text-muted">{spurious ? SPURIOUS_NOTE[lang] : NSQ_NOTE[lang]}</p>
      <dl data-testid="record">
        <Row label={t("medicineName")} value={displayName(r.name) + (r.brand ? ` (${r.brand})` : "")} big />
        {displayName(r.name) !== r.name && <p className="-mt-2 pb-2 text-[18px] text-muted" translate="no" data-testid="record-name-source">CDSCO: {r.name}</p>}
        <Row label={t("batchNo")} value={r.batch} big mono />
        <Row label={t("manufacturer")} value={r.manufacturerName || r.manufacturer} />
        {r.labelManufacturer && <Row label={lang === "hi" ? "लेबल पर कंपनी" : "Company on label"} value={r.labelManufacturer} />}
        <Row label={t("mfgExp")} value={[r.mfgDate, r.expDate].filter(Boolean).join("  →  ")} mono />
        <Row label={t("failure")} value={r.reason} />
        {r.remarks && <Row label={lang === "hi" ? "टिप्पणी" : "Remarks"} value={r.remarks} />}
        <Row label={t("testedBy")} value={[r.lab, r.reportingSource].filter(Boolean).join(" · ")} />
        <Row label={t("alertMonth")} value={monthLabel(r.month, lang)} />
      </dl>
      <div className="mt-2"><ListedNote r={r} /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-edge px-4 text-[19px] font-semibold text-ink hover:bg-sand">
          <ExternalLink size={18} /> {t("openSource")}
        </a>
        {r.pdfUrl && (
          <a href={officialLink(r).url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-edge px-4 text-[19px] font-semibold text-ink hover:bg-sand">
            <FileText size={18} /> {t("openPdf")}
          </a>
        )}
      </div>
    </Card>
  );
}
