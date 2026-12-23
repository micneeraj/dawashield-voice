// The bar at the top of every screen. It has no background of its own, so it
// sits on the page, on the Home illustration or on a result colour.
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { useApp } from "../state";
import { cx } from "./ui";
import { LogoMark } from "./Logo";
import { LanguageButton, RegionalFallbackBanner, RegionalNoVoiceNote } from "./Language";

export function TopBar({ onBack, brand, className }: { onBack?: () => void; brand?: boolean; className?: string }) {
  const { t, lang, muted, setMuted, go } = useApp();
  return (
    <header className={cx("pt-[max(12px,env(safe-area-inset-top))]", className)}>
      <div className="flex min-h-16 items-center gap-2">
        {onBack && (
          <button type="button" onClick={onBack} aria-label={t("back")} className="-ml-1 grid h-13 w-13 shrink-0 place-items-center rounded-full border-[1.5px] border-current">
            <ArrowLeft size={26} />
          </button>
        )}
        {brand && (
          <button type="button" onClick={() => go({ name: "home" })} className="flex min-h-14 min-w-0 items-center gap-2 rounded-full text-left" aria-label={t("home")}>
            <span className="shrink-0"><LogoMark size={36} /></span>
            <span className="truncate font-serif text-[22px] leading-normal text-ink">{lang === "hi" ? "दवा कवच" : "DawaShield"}</span>
          </button>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setMuted(!muted)}
            className="grid h-12 w-12 place-items-center rounded-full"
            aria-label={t("sound")}
            aria-pressed={!muted}
          >
            {muted ? <VolumeX size={24} /> : <Volume2 size={24} />}
          </button>
          <LanguageButton />
        </div>
      </div>
      <RegionalFallbackBanner />
      <RegionalNoVoiceNote />
    </header>
  );
}
