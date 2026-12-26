import { Bell, Camera, Cloud, Database, Flag, Lock, Mic, ShieldCheck, Smartphone } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "../state";
import { Disclaimer, Page } from "../components/ui";
import { LogoMark } from "../components/Logo";
import { monthLabel } from "../lib/format";

function Item({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-5">
      <h2 className="lead mb-1 flex items-start gap-3 text-ink"><span className="mt-1 shrink-0 text-muted">{icon}</span>{title}</h2>
      <p className="text-[19px] leading-normal text-muted">{children}</p>
    </section>
  );
}

export function Privacy() {
  const { t, lang } = useApp();
  const hi = lang === "hi";
  return (
    <Page title={t("privacy")}>
      <div>
        <Item icon={<Mic size={22} />} title={hi ? "आवाज़" : "Voice"}>
          {hi ? "आपका फ़ोन या ब्राउज़र बोली को शब्दों में बदलता है, और भाषा-पैक न हो तो आवाज़ Google या Apple को भेज सकता है। वह न कर सके तो 8 सेकंड तक की आवाज़ Google Gemini को भेजी जाती है। इंटरनेट होने पर आपके शब्द, और नतीजे पर पूछा गया सवाल, भी Gemini को जाते हैं। यह Google की मुफ़्त सेवा है: Google भेजी गई चीज़ रख सकता है, अपने उत्पाद बेहतर करने में लगा सकता है, और उसके लोग उसे देख-सुन सकते हैं। यह ऐप आपकी आवाज़ सेव नहीं करता। नाम या कोई निजी बात न बोलें।"
              : "Your phone or browser turns speech into text, and may send the sound to Google or Apple unless the offline language pack is installed. If it cannot, up to 8 seconds of audio is sent to Google Gemini. When online, the words, and any question you ask about a result, also go to Gemini. This is Google's free service: Google may keep what is sent, use it to improve its products, and people may review it. This app does not save your voice. Do not say names or anything private."}
        </Item>
        <Item icon={<Camera size={22} />} title={hi ? "फ़ोटो" : "Photos"}>
          {hi ? "यह ऐप फ़ोटो सेव नहीं करता। इंटरनेट होने पर फ़ोटो लेबल पढ़ने के लिए Google Gemini को भेजी जाती है। इस मुफ़्त सेवा पर Google उसे रख सकता है, अपने उत्पाद बेहतर करने में लगा सकता है, और उसके लोग उसे देख सकते हैं। सिर्फ़ दवा की फ़ोटो लें, पर्ची या नाम की नहीं। बिना इंटरनेट फ़ोटो कहीं नहीं भेजी जाती।"
              : "This app does not save photos. When online, the photo is sent to Google Gemini to read the label. On this free service Google may keep it, use it to improve its products, and people may review it. Photograph only the medicine, not a prescription or a name. Offline, the photo is not sent anywhere."}
        </Item>
        <Item icon={<Database size={22} />} title={hi ? "दवा पेटी और परिवार" : "Cabinet and family"}>
          {hi ? "आपकी दवाएँ और परिवार के नंबर इसी फ़ोन में रहते हैं। कोई खाता, नाम या फ़ोन नंबर नहीं माँगा जाता।"
              : "Your medicines and family numbers stay on this phone. No account, name or phone number is asked for."}
        </Item>
        <Item icon={<Bell size={22} />} title={hi ? "सूचनाएँ (सिर्फ़ आपकी मर्ज़ी से)" : "Notifications (only if you opt in)"}>
          {hi ? "सूचनाएँ चालू करने पर ही हमारे Firebase सर्वर पर रखा जाता है: सूचना भेजने का कोड, भाषा, और हर सहेजी दवा का बैच नंबर, कंपनी और समाप्ति महीना। दवा का नाम, आपका नाम, फ़ोन, बीमारी या दवा किसके लिए है, कभी नहीं। हर फ़ोन सिर्फ़ अपना डेटा देख सकता है। बंद करते ही सब मिट जाता है।"
              : "Only if you turn on notifications, our Firebase server keeps: a notification code, your language, and for each saved medicine its batch number, company and expiry month. Never the medicine name, your name, phone, illness or who it is for. Each phone can only see its own data. Turning it off deletes it all."}
        </Item>
        <Item icon={<Flag size={22} />} title={hi ? "गलत नतीजे की रिपोर्ट" : "Wrong-result reports"}>
          {hi ? "रिपोर्ट में सिर्फ़ नतीजे का रंग, बैच, कंपनी, रिकॉर्ड ID और आपकी छोटी टिप्पणी जाती है। कोई निजी जानकारी नहीं।"
              : "A report contains only the result colour, batch, company, record IDs and your short note. No personal details."}
        </Item>
        <Item icon={<Cloud size={22} />} title={hi ? "क्लाउड AI" : "Cloud AI"}>
          {hi ? "‘आसान व्याख्या’ और सवालों के लिए सिर्फ़ सरकारी रिकॉर्ड और आपका सवाल भेजा जाता है। हर AI जवाब पर लिखा होता है कि वह फ़ोन पर बना या क्लाउड में।"
              : "For explanations and questions only the official record and your question are sent. Every AI answer is labelled On this device or Cloud."}
        </Item>
        <Item icon={<Lock size={22} />} title={hi ? "विश्लेषण नहीं" : "No tracking"}>
          {hi ? "कोई विज्ञापन या ट्रैकिंग नहीं।" : "No ads, no analytics, no tracking."}
        </Item>
      </div>
      <Disclaimer className="border-t border-line pt-5" />
    </Page>
  );
}

export function About() {
  const { t, lang, dataset } = useApp();
  const hi = lang === "hi";
  const m = dataset?.meta;
  return (
    <Page title={t("about")}>
      <div className="flex flex-col items-center pb-6 text-center">
        <LogoMark size={88} />
        <h2 className="title mt-3">{hi ? "दवा कवच" : "DawaShield"}</h2>
        <p className="mt-2 text-[20px] leading-normal text-muted">
          {hi ? "माँ की दवा की अलमारी को सुरक्षा की जानकारी के लिए इंटरनेट, अंग्रेज़ी या बैच नंबर की समझ की ज़रूरत नहीं होनी चाहिए।"
              : "Your mother's medicine cabinet shouldn't need an internet connection, English literacy or a technical understanding of batch numbers to stay informed about medicine safety."}
        </p>
      </div>
      <div>
        <Item icon={<ShieldCheck size={22} />} title={hi ? "तीन ही नतीजे" : "Only three results"}>
          {hi ? "लाल: सरकारी चेतावनी से मेल। पीला: मिलता-जुलता, पक्का कीजिए। धूसर: सूची में नहीं मिला — यह सुरक्षा की गारंटी नहीं। ऐप कभी नहीं कहता कि दवा सुरक्षित है।"
              : "Red: matches an official alert. Amber: possible match, please confirm. Grey: not found in the list — not a safety guarantee. The app never says a medicine is safe."}
        </Item>
        <Item icon={<Smartphone size={22} />} title={hi ? "हाइब्रिड AI" : "Hybrid AI"}>
          {hi ? "Firebase AI Logic: फ़ोन पर Gemini Nano और क्लाउड में Gemini Flash। मिलान हमेशा सादे कोड से, फ़ोन पर।"
              : "Firebase AI Logic: Gemini Nano on the device and Gemini Flash in the cloud. Matching is always plain code, on the device."}
        </Item>
        <Item icon={<Database size={22} />} title={hi ? "सरकारी आँकड़े" : "Official data"}>
          {m ? (hi ? `CDSCO के ${m.records.toLocaleString("en-IN")} रिकॉर्ड, ${monthLabel(m.earliestMonth, lang)} से ${monthLabel(m.latestMonth, lang)} तक। कुछ राज्य हर महीने जानकारी नहीं भेजते।`
                    : `${m.records.toLocaleString("en-IN")} CDSCO records, ${monthLabel(m.earliestMonth, lang)} to ${monthLabel(m.latestMonth, lang)}. Some states do not report every month.`) : "CDSCO"}
        </Item>
      </div>
      <div className="flex flex-col items-center gap-1 border-t border-line py-5 text-center text-[18px] text-muted">
        <span>Built by Neeraj Kumar</span>
        <span>MIT licence</span>
        <span>#BuildHybridAI 2026</span>
      </div>
      <Disclaimer />
    </Page>
  );
}
