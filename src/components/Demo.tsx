import { FlaskConical } from "lucide-react";
import { useApp } from "../state";
import { useRunCheck } from "../useCheck";
import { cx } from "./ui";
import { DEMO_BATCHES, demoInputs } from "../lib/demo";

const TXT = {
  title: { hi: "डेमो आज़माएँ", en: "Try a demo" },
  sub: { hi: "असली CDSCO चेतावनी वाले बैच (सरकारी सूची से)", en: "Real batches from official CDSCO alerts" },
};

/** Clearly labelled demo: real RED batches from the official list, filled exactly as on the record. */
export function DemoButtons({ compact, className }: { compact?: boolean; className?: string }) {
  const { lang, dataset } = useApp();
  const runCheck = useRunCheck();
  const demos = demoInputs(dataset?.records ?? []);
  if (!demos.length) return null;
  return (
    <section className={cx(className)} data-testid="demo">
      <p className="flex flex-wrap items-center gap-2 text-[19px] font-semibold text-ink">
        <FlaskConical size={20} className="text-muted" aria-hidden /> {TXT.title[lang]}
        <span className="rounded-full border border-edge px-3 text-[18px] font-medium text-muted">Demo</span>
      </p>
      {!compact && <p className="mt-1 text-[18px] leading-snug text-muted">{TXT.sub[lang]}</p>}
      <div className="mt-3 grid gap-2">
        {demos.map((d) => (
          <button key={d.batch} onClick={() => runCheck({ ...d, demo: true })} data-testid="demo-btn" data-batch={d.batch}
            className="flex min-h-14 items-center justify-between gap-3 rounded-full border-[1.5px] border-edge px-5 text-ink hover:bg-sand active:scale-[0.98]">
            <span className="num text-[20px] font-bold">{d.batch}</span>
            <span className="truncate text-[18px] text-muted" translate="no">{d.short}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export { DEMO_BATCHES };
