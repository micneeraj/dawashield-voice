import { useState } from "react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { Home as HomeIcon, Package, Settings as SettingsIcon, Users } from "lucide-react";
import { useApp, type Screen } from "./state";
import { StatusPill, cx } from "./components/ui";
import { LogoMark } from "./components/Logo";
import Home from "./screens/Home";
import Voice from "./screens/Voice";
import Photo from "./screens/Photo";
import TypeCheck from "./screens/TypeCheck";
import Result from "./screens/Result";
import Cabinet from "./screens/Cabinet";
import Family from "./screens/Family";
import Settings from "./screens/Settings";
import { About, Privacy } from "./screens/Info";
import Report from "./screens/Report";
import { FirstRun, How, Invite, Transparency, Why } from "./screens/Pages";
import { Welcome } from "./components/Welcome";
import { WELCOME_KEY } from "./lib/profile";
import { TranslationLayer } from "./components/Language";

const TABS: { name: Screen["name"]; icon: typeof HomeIcon; key: "home" | "cabinetShort" | "family" | "settings" }[] = [
  { name: "home", icon: HomeIcon, key: "home" },
  { name: "cabinet", icon: Package, key: "cabinetShort" },
  { name: "family", icon: Users, key: "family" },
  { name: "settings", icon: SettingsIcon, key: "settings" },
];

function BottomNav() {
  const { screen, go, t } = useApp();
  return (
    <nav className="sticky bottom-0 z-20 border-t border-line bg-paper px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1" aria-label="Main">
      <ul className="grid grid-cols-[repeat(4,minmax(min-content,1fr))] gap-x-1">
        {TABS.map(({ name, icon: Icon, key }) => {
          const active = screen.name === name;
          return (
            <li key={name}>
              <button
                onClick={() => go(name === "home" ? { name: "home" } : ({ name } as Screen))}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "nav-label flex min-h-16 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-center",
                  active ? "font-bold text-ink" : "font-medium text-muted",
                )}
              >
                <span className={cx("grid h-8 w-14 place-items-center rounded-full", active && "bg-sand")}>
                  <Icon size={23} strokeWidth={active ? 2.4 : 2} />
                </span>
                {t(key)}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Wide screens only: what DawaShield is, beside the phone frame. */
function DesktopAside() {
  const { lang, dataMeta } = useApp();
  const hi = lang === "hi";
  const points = hi
    ? ["बोलकर, लिखकर या पत्ते की फ़ोटो से जाँच", "हिन्दी और अंग्रेज़ी बिना इंटरनेट, 5 और भारतीय भाषाएँ इंटरनेट के साथ", "सरकारी सूची फ़ोन में, बिना इंटरनेट भी", "रंग सादे कोड से तय होता है, AI से नहीं"]
    : ["Speak, type or photograph the strip", "Hindi and English offline, 5 more Indian languages online", "The official list lives on the phone, works offline", "The colour is decided by plain code, never by AI"];
  return (
    <aside className="hidden w-[400px] shrink-0 lg:block" aria-label="About DawaShield">
      <div className="flex items-center gap-3">
        <LogoMark size={52} />
        <span className="font-serif text-[30px] text-ink">{hi ? "दवा कवच" : "DawaShield"}</span>
      </div>
      <h2 className="display mt-6 text-ink">
        {hi ? "अपने परिवार की दवाएँ सरकारी CDSCO चेतावनियों से जाँचिए" : "Check your family's medicines against official CDSCO alerts"}
      </h2>
      <ul className="mt-6">
        {points.map((p) => (
          <li key={p} className="border-t border-line py-3 text-[19px] leading-snug text-muted">{p}</li>
        ))}
      </ul>
      {dataMeta && (
        <div className="border-t border-line pt-4 text-[18px] text-muted">
          <p className="font-semibold text-ink">{dataMeta.records.toLocaleString("en-IN")} {hi ? "सरकारी रिकॉर्ड" : "official records"}</p>
          <p className="num">{dataMeta.earliestMonth} → {dataMeta.latestMonth}</p>
          <p className="mt-3">Built by Neeraj Kumar</p>
        </div>
      )}
    </aside>
  );
}

function CurrentScreen() {
  const { screen } = useApp();
  switch (screen.name) {
    case "voice": return <Voice key="voice" />;
    case "photo": return <Photo key="photo" />;
    case "type": return <TypeCheck key="type" />;
    case "result": return <Result key="result" />;
    case "cabinet": return <Cabinet key="cabinet" />;
    case "family": return <Family key="family" />;
    case "settings": return <Settings key="settings" />;
    case "privacy": return <Privacy key="privacy" />;
    case "about": return <About key="about" />;
    case "report": return <Report key="report" />;
    case "how": return <How key="how" />;
    case "why": return <Why key="why" />;
    case "transparency": return <Transparency key="transparency" />;
    case "invite": return <Invite key="invite" />;
    default: return <Home key="home" />;
  }
}

const FR_KEY = "ds-first-run-v2";
function useFirstRun(): [boolean, () => void] {
  const [show, setShow] = useState(() => { try { return localStorage.getItem(FR_KEY) !== "1"; } catch { return true; } });
  return [show, () => { try { localStorage.setItem(FR_KEY, "1"); } catch { /* ignore */ } setShow(false); }];
}

function useWelcome(): [boolean, () => void] {
  const [show, setShow] = useState(() => { try { return localStorage.getItem(WELCOME_KEY) !== "1"; } catch { return true; } });
  return [show, () => { try { localStorage.setItem(WELCOME_KEY, "1"); } catch { /* ignore */ } setShow(false); }];
}

export default function App() {
  const [firstRun, doneFirstRun] = useFirstRun();
  const [welcome, doneWelcome] = useWelcome();
  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh sm:flex sm:items-center sm:justify-center sm:gap-16 sm:py-8">
      <DesktopAside />
      {/* On wide screens the app sits in a phone-width frame. */}
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-paper sm:mx-0 sm:h-[min(900px,calc(100dvh-64px))] sm:min-h-0 sm:w-[440px] sm:shrink-0 sm:overflow-hidden sm:rounded-[44px] sm:border-[10px] sm:border-frame sm:shadow-rest">
        <div id="scroller" className="no-scrollbar flex flex-1 flex-col sm:overflow-y-auto">
          <main className="flex-1">
            <AnimatePresence mode="wait">
              <CurrentScreen />
            </AnimatePresence>
            {/* Real network state and where the last AI answer was made. */}
            <div className="flex justify-center px-6 pb-[calc(env(safe-area-inset-bottom)+20px)]"><StatusPill /></div>
          </main>
          <BottomNav />
        </div>
      </div>
      {welcome ? <Welcome onDone={doneWelcome} /> : firstRun && <FirstRun onDone={doneFirstRun} />}
      <TranslationLayer />
    </div>
    </MotionConfig>
  );
}
