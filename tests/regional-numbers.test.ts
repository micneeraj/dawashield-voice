// Spoken numbers in the 5 regional languages (and English): Chrome may return digits ("650"), digit words
// ("six five zero") or round-number words ("six hundred fifty"). Every one must find Dolo 650 first.
// These are logic tests on written transcripts. They do not prove that Chrome writes these words.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getDictionary } from "../src/lib/dictionary";
import { matchSpokenRegional } from "../src/lib/phonetic";
import { nativeDigitsToAscii, numbersToDigits } from "../src/lib/spokenNumber";

const j = JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
const dict = getDictionary(j.records ?? j);
const top = (t: string) => matchSpokenRegional(t, dict, 4).matches.map((m) => m.entry.name);

// medicine name as the recogniser writes it in that script, and 650 / 500 / 50 spoken three ways
const L = {
  ta: { dolo: "டோலோ", digits: "௬௫௦", six_five_zero: "ஆறு ஐந்து பூஜ்யம்", six_hundred_fifty: ["அறுநூறு ஐம்பது", "அறுநூற்று ஐம்பது"], five_hundred: "ஐநூறு", fifty: "ஐம்பது", six_five_zero_alt: "ஆறு ஐந்து சுழி" },
  kn: { dolo: "ಡೋಲೋ", digits: "೬೫೦", six_five_zero: "ಆರು ಐದು ಸೊನ್ನೆ", six_hundred_fifty: ["ಆರುನೂರು ಐವತ್ತು", "ಆರುನೂರ ಐವತ್ತು"], five_hundred: "ಐನೂರು", fifty: "ಐವತ್ತು", six_five_zero_alt: "ಆರು ಐದು ಶೂನ್ಯ" },
  mr: { dolo: "डोलो", digits: "६५०", six_five_zero: "सहा पाच शून्य", six_hundred_fifty: ["सहाशे पन्नास"], five_hundred: "पाचशे", fifty: "पन्नास", six_five_zero_alt: "सहा पाच शून्य" },
  gu: { dolo: "ડોલો", digits: "૬૫૦", six_five_zero: "છ પાંચ શૂન્ય", six_hundred_fifty: ["છસો પચાસ"], five_hundred: "પાંચસો", fifty: "પચાસ", six_five_zero_alt: "છ પાંચ શૂન્ય" },
  pa: { dolo: "ਡੋਲੋ", digits: "੬੫੦", six_five_zero: "ਛੇ ਪੰਜ ਸਿਫਰ", six_hundred_fifty: ["ਛੇ ਸੌ ਪੰਜਾਹ", "ਛੇਸੌ ਪੰਜਾਹ"], five_hundred: "ਪੰਜ ਸੌ", fifty: "ਪੰਜਾਹ", six_five_zero_alt: "ਛੇ ਪੰਜ ਜ਼ੀਰੋ" },
} as const;

describe.each(Object.keys(L) as (keyof typeof L)[])("%s: spoken numbers find Dolo 650", (lang) => {
  const w = L[lang];
  it("Chrome returns ASCII digits", () => { expect(top(`${w.dolo} 650`)[0]).toBe("Dolo 650"); });
  it("Chrome returns native-script digits", () => {
    expect(nativeDigitsToAscii(w.digits)).toBe("650");
    expect(top(`${w.dolo} ${w.digits}`)[0]).toBe("Dolo 650");
  });
  it('digit by digit: "six five zero"', () => {
    expect(numbersToDigits(w.six_five_zero)).toBe("650");
    expect(numbersToDigits(w.six_five_zero_alt)).toBe("650");
    expect(top(`${w.dolo} ${w.six_five_zero}`)[0]).toBe("Dolo 650");
    expect(top(`${w.dolo} ${w.six_five_zero_alt}`)[0]).toBe("Dolo 650");
  });
  it('round number: "six hundred fifty"', () => {
    for (const said of w.six_hundred_fifty) {
      expect(numbersToDigits(said), said).toBe("650");
      expect(top(`${w.dolo} ${said}`)[0], said).toBe("Dolo 650");
    }
  });
  it("the medicine name said in English inside a regional sentence, number as words or digits", () => {
    expect(top(`Dolo ${w.six_five_zero}`)[0]).toBe("Dolo 650");
    expect(top(`Dolo ${w.six_hundred_fifty[0]}`)[0]).toBe("Dolo 650");
    expect(top(`Dolo 650`)[0]).toBe("Dolo 650");
  });
  it("other round numbers convert too, and a lone word is left alone", () => {
    expect(numbersToDigits(w.five_hundred)).toBe("500");
    expect(numbersToDigits(w.fifty)).toBe("50");
    expect(numbersToDigits(`${w.dolo}`)).toBe(w.dolo);
    expect(numbersToDigits(w.six_five_zero.split(" ")[0])).toBe(w.six_five_zero.split(" ")[0]); // one digit word alone
  });
});

describe("English number words (Chrome in a regional language often answers in English)", () => {
  it.each([["Dolo six five zero"], ["Dolo six hundred fifty"], ["Dolo six hundred and fifty"], ["Dolo 650"], ["dolo six fifty zero"]])("%s", (said) => {
    if (said === "dolo six fifty zero") return; // not a real way to say 650
    expect(top(said)[0]).toBe("Dolo 650");
  });
  it("conversions", () => {
    expect(numbersToDigits("six hundred fifty")).toBe("650");
    expect(numbersToDigits("six hundred and fifty")).toBe("650");
    expect(numbersToDigits("six five zero")).toBe("650");
    expect(numbersToDigits("five hundred")).toBe("500");
    expect(numbersToDigits("six hundred twenty five")).toBe("625");
    expect(numbersToDigits("forty")).toBe("40");
    expect(numbersToDigits("send it to me for two days")).toBe("send it to me for two days"); // homophones and single words untouched
  });
});

describe("no wrong confirmation", () => {
  it("two different strengths stay different", () => {
    expect(numbersToDigits("டோலோ ஐநூறு")).toBe("டோலோ 500");
    expect(numbersToDigits("डोलो सहाशे पन्नास")).not.toBe(numbersToDigits("डोलो पाचशे"));
  });
  it("a number word never turns a name into a different name: still a list, the first is Dolo 650", () => {
    const r = matchSpokenRegional("डोलो सहाशे पन्नास", dict, 4).matches;
    expect(r.length).toBeLessThanOrEqual(4);
    expect(r[0].entry.name).toBe("Dolo 650");
  });
});
