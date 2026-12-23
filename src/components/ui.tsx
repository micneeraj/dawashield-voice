import { motion } from "framer-motion";
import { useEffect, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { AlertOctagon, AlertTriangle, Camera, ChevronDown, ChevronRight, Cloud, ImageUp, Info, Keyboard, RotateCcw, ScanSearch, ShieldCheck, Smartphone } from "lucide-react";
import { useApp } from "../state";
import { TopBar } from "./TopBar";
import { DISCLAIMER, ERRORS, RECOVERY_LABEL } from "../content/messages";
import { STATUS_LABEL, offlineFacts, statusKind } from "../lib/status";
import { nanoAvailability } from "../lib/ai";
import { RECOVERY, type ErrorKey, type Recovery } from "../lib/errors";
import { sourceLabel } from "../lib/source";
import type { Level, Source } from "../lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "soft";
  icon?: ReactNode;
  full?: boolean;
};
/** Pill buttons. Only "primary" is blue: one per screen. */
export function Button({ variant = "primary", icon, full, className, children, ...p }: BtnProps) {
  const v = {
    primary: "min-h-16 bg-cta text-white text-[21px] hover:bg-cta-deep",
    secondary: "min-h-14 border-[1.5px] border-edge text-ink text-[19px] hover:bg-sand",
    soft: "min-h-14 bg-sand text-ink text-[19px] hover:bg-line",
    ghost: "min-h-14 text-muted text-[19px] underline underline-offset-4 decoration-edge hover:bg-sand",
    danger: "min-h-14 bg-ink text-white text-[19px]",
  }[variant];
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-2.5 rounded-full px-5 py-2 text-center font-semibold leading-tight active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none",
        v, full && "w-full", className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  return <div {...rest} className={cx("rounded-[24px] border border-line bg-surface", className)}>{children}</div>;
}

export function Page({ title, children, onBack }: { title?: string; children: ReactNode; onBack?: () => void }) {
  const { back } = useApp();
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className="px-6 pb-8"
    >
      <TopBar onBack={onBack ?? back} />
      {title && <h1 className="title mb-6 mt-2 text-ink">{title}</h1>}
      {children}
    </motion.div>
  );
}

/** A section of a page: hairline above, serif heading, no box. */
export function Section({ title, children, className, ...rest }: { title?: ReactNode; children: ReactNode; className?: string } & Omit<HTMLAttributes<HTMLElement>, "title" | "className" | "children">) {
  return (
    <section {...rest} className={cx("border-t border-line py-6", className)}>
      {title && <h2 className="lead mb-3 text-ink">{title}</h2>}
      {children}
    </section>
  );
}

/** A full-width row that leads somewhere. */
export function LinkRow({ icon, children, onClick, testId }: { icon?: ReactNode; children: ReactNode; onClick: () => void; testId?: string }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} className="flex min-h-16 w-full items-center gap-4 border-t border-line py-3 text-left hover:bg-sand/60">
      {icon && <span className="shrink-0 text-muted" aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1 text-[20px] font-medium leading-snug text-ink">{children}</span>
      <ChevronRight size={22} className="shrink-0 text-muted" aria-hidden />
    </button>
  );
}

/** Visible chip on every AI output: "On this device" or "Cloud". */
export function SourceChip({ source }: { source: Source }) {
  const { lang } = useApp();
  const device = source === "device";
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-edge px-3 py-1 text-[18px] font-medium text-muted",
      )}
      data-testid="source-chip"
    >
      {device ? <Smartphone size={17} aria-hidden /> : <Cloud size={17} aria-hidden />}
      {sourceLabel(source, lang)}
    </span>
  );
}

export const LEVEL_STYLE: Record<Level, { bg: string; line: string; ink: string; icon: typeof Info; field: string }> = {
  RED: { bg: "bg-red-soft", line: "border-red-line", ink: "text-red-ink", icon: AlertOctagon, field: "bg-red-bar text-white" },
  AMBER: { bg: "bg-amber-soft", line: "border-amber-line", ink: "text-amber-ink", icon: AlertTriangle, field: "bg-amber-bar text-ink" },
  GREY: { bg: "bg-grey-soft", line: "border-grey-line", ink: "text-grey-ink", icon: Info, field: "bg-grey-bar text-white" },
  UNREADABLE: { bg: "bg-sand", line: "border-edge", ink: "text-ink", icon: ScanSearch, field: "bg-sand text-ink" },
};

export function LevelPill({ level, label }: { level: Level; label: string }) {
  const s = LEVEL_STYLE[level];
  const Icon = s.icon;
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[18px] font-semibold", s.bg, s.line, s.ink)}>
      <Icon size={17} aria-hidden />
      {label}
    </span>
  );
}

export function Disclaimer({ className }: { className?: string }) {
  const { lang } = useApp();
  return (
    <p className={cx("flex items-start gap-2.5 text-[18px] leading-snug text-muted", className)} role="note">
      <Info size={18} className="mt-1 shrink-0" aria-hidden />
      {DISCLAIMER[lang]}
    </p>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[19px] font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[18px] leading-snug text-muted">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "min-h-16 w-full rounded-2xl border-[1.5px] border-edge bg-surface px-4 text-[21px] text-ink placeholder:text-muted focus:border-ink focus:outline-none";

export function Spinner({ label }: { label: string }) {
  return (
    <div className="py-8" role="status" aria-live="polite" aria-busy="true" data-testid="skeleton">
      <p className="lead mb-6 text-center text-ink">{label}</p>
      <div className="skeleton h-5 w-4/5" />
      <div className="skeleton mt-4 h-5 w-full" />
      <div className="skeleton mt-4 h-5 w-2/3" />
    </div>
  );
}

export function Facts({ nano }: { nano: string }) {
  const { lang } = useApp();
  return (
    <ul className="space-y-2" data-testid="offline-facts">
      {offlineFacts(nano, lang).map((f) => (
        <li key={f.key} className="flex items-start gap-2.5 text-[18px] leading-snug text-ink" data-key={f.key} data-ok={String(f.ok)}>
          <span className={cx("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", f.ok === true ? "bg-ink" : f.ok === false ? "border-2 border-ink" : "bg-edge")} aria-hidden />
          {f.text}
        </li>
      ))}
    </ul>
  );
}

/** Permanent header pill: real network state + the SDK's inferenceSource of the last AI answer. */
export function StatusPill() {
  const { lang, online, lastAi } = useApp();
  const kind = statusKind(online, lastAi);
  const [nano, setNano] = useState("…");
  const [open, setOpen] = useState(false);
  useEffect(() => { nanoAvailability().then(setNano).catch(() => setNano("unavailable")); }, []);
  const tip = offlineFacts(nano, lang).map((f) => f.text).join("\n");
  const Icon = kind === "cloud" ? Cloud : kind === "device" ? Smartphone : ShieldCheck;
  return (
    <span className="relative inline-block">
    <button
      type="button"
      onClick={() => setOpen(!open)}
      title={tip}
      aria-expanded={open}
      className="inline-flex min-h-12 items-center gap-2 rounded-full px-3 py-2 text-[18px] font-medium text-muted hover:bg-sand"
      role="status"
      aria-live="polite"
      data-testid="status-pill"
      data-kind={kind}
      data-online={online ? "1" : "0"}
    >
      <span className={cx("h-2.5 w-2.5 shrink-0 rounded-full", online ? "bg-ink" : "border-2 border-ink")} aria-label={online ? "online" : "offline"} />
      <Icon size={17} aria-hidden />
      {STATUS_LABEL[kind][lang]}
      <Info size={16} aria-hidden />
    </button>
    {open && (
      <span className="absolute bottom-full left-1/2 z-30 mb-2 block w-[300px] -translate-x-1/2 rounded-2xl border border-line bg-surface p-4 text-left shadow-rest" data-testid="status-popover">
        <Facts nano={nano} />
      </span>
    )}
    </span>
  );
}

/** One quiet row for secondary detail: hairline, serif title, chevron. */
export const rowCls = "flex min-h-16 w-full cursor-pointer list-none items-center gap-3 py-3 text-left";

/** Labelled, closed-by-default section for secondary detail. Native details: keyboard and screen-reader safe. */
export function Collapse({ title, children, testId, summaryTestId }: { title: string; children: ReactNode; testId?: string; summaryTestId?: string }) {
  return (
    <details className="group border-t border-line" data-testid={testId}>
      <summary className={cx(rowCls, "[&::-webkit-details-marker]:hidden")} data-testid={summaryTestId}>
        <span className="lead min-w-0 flex-1 text-ink">{title}</span>
        <ChevronDown size={24} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-6 pt-1">{children}</div>
    </details>
  );
}

/** Human error message with recovery buttons. */
export function ErrorCard({ k, on, testId }: { k: ErrorKey; on: Partial<Record<Recovery, () => void>>; testId?: string }) {
  const { lang } = useApp();
  const actions = RECOVERY[k].filter((a) => on[a]);
  const ICON: Record<Recovery, ReactNode> = { retry: <RotateCcw size={20} />, type: <Keyboard size={20} />, closer: <Camera size={20} />, gallery: <ImageUp size={20} /> };
  return (
    <div className="border-y border-line py-4" role="alert" data-testid={testId ?? "error-card"} data-error={k}>
      <p className="flex items-start gap-2.5 text-[19px] font-medium leading-snug text-ink">
        <AlertTriangle size={22} className="mt-0.5 shrink-0" aria-hidden />
        {ERRORS[k][lang]}
      </p>
      {actions.length > 0 && (
        <div className={cx("mt-3 grid gap-2", actions.length > 1 && "grid-cols-2")}>
          {actions.map((a) => (
            <Button key={a} variant="secondary" icon={ICON[a]} onClick={on[a]} data-testid={`recover-${a}`}>
              {RECOVERY_LABEL[a][lang]}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
