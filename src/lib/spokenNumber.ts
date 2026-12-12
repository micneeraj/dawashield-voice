// Spoken numbers in a medicine phrase, for the regional languages (Tamil, Kannada, Marathi, Gujarati,
// Punjabi) and English: "Dolo six five zero" and "Dolo six hundred fifty" both become "Dolo 650".
// Plain code, exact words only, nothing is guessed from a sound-alike. Digits that Chrome already wrote
// (650, or ௬௫௦ in Tamil digits) are left alone or turned into 0-9. Only used to FIND medicines:
// the user still picks from a list. The word lists were written without a native speaker and are
// listed for review in i18n/review/number-words.md.
import { digitOfWord, extractSpokenBatch, normaliseWord as nk, type SpokenBatch } from "./spokenBatch";

const table = (rows: [string, number][]) => new Map(rows.map(([w, n]) => [nk(w), n]));

// 100..900 as ONE word (Tamil, Kannada, Marathi, Gujarati), including the joining forms used before a remainder.
const HUNDRED_WORDS = table([
  ["நூறு", 100], ["நூற்று", 100], ["இருநூறு", 200], ["இருநூற்று", 200], ["முந்நூறு", 300], ["முந்நூற்று", 300], ["நானூறு", 400], ["நானூற்று", 400],
  ["ஐநூறு", 500], ["ஐந்நூறு", 500], ["ஐநூற்று", 500], ["ஐந்நூற்று", 500], ["அறுநூறு", 600], ["அறுநூற்று", 600], ["எழுநூறு", 700], ["எழுநூற்று", 700],
  ["எண்ணூறு", 800], ["எண்ணூற்று", 800], ["தொள்ளாயிரம்", 900],
  ["ನೂರು", 100], ["ನೂರ", 100], ["ಇನ್ನೂರು", 200], ["ಇನ್ನೂರ", 200], ["ಮುನ್ನೂರು", 300], ["ಮುನ್ನೂರ", 300], ["ನಾನೂರು", 400], ["ನಾನೂರ", 400],
  ["ಐನೂರು", 500], ["ಐನೂರ", 500], ["ಆರುನೂರು", 600], ["ಆರುನೂರ", 600], ["ಆರುನೂರಾ", 600], ["ಏಳುನೂರು", 700], ["ಏಳುನೂರ", 700],
  ["ಎಂಟುನೂರು", 800], ["ಎಂಟುನೂರ", 800], ["ಒಂಬೈನೂರು", 900], ["ಒಂಬೈನೂರ", 900],
  ["शंभर", 100], ["दोनशे", 200], ["तीनशे", 300], ["चारशे", 400], ["पाचशे", 500], ["सहाशे", 600], ["सातशे", 700], ["आठशे", 800], ["नऊशे", 900],
  ["સો", 100], ["બસો", 200], ["ત્રણસો", 300], ["ચારસો", 400], ["પાંચસો", 500], ["છસો", 600], ["સાતસો", 700], ["આઠસો", 800], ["નવસો", 900],
  ["ਛੇਸੌ", 600], ["ਪੰਜਸੌ", 500],
]);
// "hundred" said as its own word after a digit word: "six hundred", Punjabi "ਛੇ ਸੌ", Hindi-style "छह सौ".
const HUNDRED_MARK = new Set(["hundred", "ਸੌ", "ਸੋ", "सौ", "hundreds"].map(nk));

// Tens and the other round numbers people say for strengths (5 mg .. 95), one word each.
const TENS_WORDS = table([
  ["ten", 10], ["fifteen", 15], ["twenty", 20], ["thirty", 30], ["forty", 40], ["fifty", 50], ["sixty", 60], ["seventy", 70], ["eighty", 80], ["ninety", 90],
  ["பத்து", 10], ["பதினைந்து", 15], ["இருபது", 20], ["இருபத்தைந்து", 25], ["முப்பது", 30], ["நாற்பது", 40], ["ஐம்பது", 50], ["ஐம்பத்தைந்து", 55], ["அறுபது", 60], ["எழுபது", 70], ["எழுபத்தைந்து", 75], ["எண்பது", 80], ["தொண்ணூறு", 90],
  ["ಹತ್ತು", 10], ["ಹದಿನೈದು", 15], ["ಇಪ್ಪತ್ತು", 20], ["ಇಪ್ಪತ್ತೈದು", 25], ["ಮೂವತ್ತು", 30], ["ನಲವತ್ತು", 40], ["ಐವತ್ತು", 50], ["ಐವತ್ತೈದು", 55], ["ಅರವತ್ತು", 60], ["ಎಪ್ಪತ್ತು", 70], ["ಎಪ್ಪತ್ತೈದು", 75], ["ಎಂಬತ್ತು", 80], ["ತೊಂಬತ್ತು", 90],
  ["दहा", 10], ["पंधरा", 15], ["वीस", 20], ["पंचवीस", 25], ["तीस", 30], ["चाळीस", 40], ["पन्नास", 50], ["पंचावन्न", 55], ["साठ", 60], ["सत्तर", 70], ["पंचाहत्तर", 75], ["ऐंशी", 80], ["नव्वद", 90],
  ["દસ", 10], ["પંદર", 15], ["વીસ", 20], ["પચીસ", 25], ["ત્રીસ", 30], ["ચાલીસ", 40], ["પચાસ", 50], ["પંચાવન", 55], ["સાઠ", 60], ["સિત્તેર", 70], ["પંચોતેર", 75], ["એંસી", 80], ["નેવું", 90],
  ["ਦਸ", 10], ["ਪੰਦਰਾਂ", 15], ["ਵੀਹ", 20], ["ਪੱਚੀ", 25], ["ਤੀਹ", 30], ["ਚਾਲੀ", 40], ["ਪੰਜਾਹ", 50], ["ਪੰਜਵੰਜਾ", 55], ["ਸੱਠ", 60], ["ਸੱਤਰ", 70], ["ਪਚੰਤਰ", 75], ["ਅੱਸੀ", 80], ["ਨੱਬੇ", 90],
]);

// English homophones of digits ("to", "for", "won") are real words in an English sentence: never a number here.
const NOT_IN_RUN = new Set(["to", "too", "for", "won", "oh"].map(nk));
const AND = new Set(["and", "आणि", "અને", "ਅਤੇ", "மற்றும்", "ಮತ್ತು"].map(nk));

const NATIVE_ZERO = [0x966, 0xa66, 0xae6, 0xce6, 0xbe6];
/** Native-script digits (௬௫௦, ६५०, ੬੫੦ ...) to 0-9. */
export function nativeDigitsToAscii(text: string): string {
  return [...text].map((ch) => { const cp = ch.codePointAt(0)!; const z = NATIVE_ZERO.find((b) => cp >= b && cp <= b + 9); return z === undefined ? ch : String(cp - z); }).join("");
}

const strip = (t: string) => t.replace(/^[\s,.;:!?।"'()]+|[\s,.;:!?।"'()]+$/g, "");
const unit = (t: string | undefined): number | null => { if (!t) return null; const d = digitOfWord(strip(t)); return d !== undefined && d !== "0" && !NOT_IN_RUN.has(nk(strip(t))) ? Number(d) : null; };

/** Number words in a phrase turned into digits. Two styles:
 *  - digit by digit: "six five zero" -> "650" (two or more digit words in a row)
 *  - round numbers:  "six hundred fifty" / "அறுநூற்று ஐம்பது" / "सहाशे पन्नास" -> "650"
 *  Everything else is returned unchanged. A single digit word on its own is left as it is. */
export function numbersToDigits(phrase: string): string {
  const toks = nativeDigitsToAscii(phrase).split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < toks.length; ) {
    const t = nk(strip(toks[i]));
    // 1. hundreds: one word (அறுநூறு), or digit word + "hundred" (six hundred, ਛੇ ਸੌ)
    let hundreds = HUNDRED_WORDS.get(t) ?? null;
    let used = 1;
    if (hundreds === null && unit(toks[i]) !== null && HUNDRED_MARK.has(nk(strip(toks[i + 1] ?? "")))) { hundreds = unit(toks[i])! * 100; used = 2; }
    if (hundreds !== null) {
      let value = hundreds, j = i + used;
      if (AND.has(nk(strip(toks[j] ?? "")))) j++;
      const tens = TENS_WORDS.get(nk(strip(toks[j] ?? "")));
      if (tens !== undefined) { value += tens; j++; const u = tens % 10 === 0 && tens >= 20 ? unit(toks[j]) : null; if (u !== null) { value += u; j++; } }
      else { const u = unit(toks[j]); if (u !== null && unit(toks[j + 1]) === null) { value += u; j++; } }
      out.push(String(value)); i = j; continue;
    }
    // 2. a round number on its own ("fifty", "ஐம்பது"), with an optional unit ("fifty five")
    const tens = TENS_WORDS.get(t);
    if (tens !== undefined) {
      let value = tens, j = i + 1;
      const u = tens % 10 === 0 && tens >= 20 ? unit(toks[j]) : null;
      if (u !== null) { value += u; j++; }
      out.push(String(value)); i = j; continue;
    }
    // 3. digit by digit: two or more digit words in a row
    const run: string[] = [];
    let j = i;
    while (j < toks.length) { const k = nk(strip(toks[j])); const d = digitOfWord(k); if (d === undefined || NOT_IN_RUN.has(k) || HUNDRED_WORDS.has(k) || TENS_WORDS.has(k)) break; run.push(d); j++; }
    if (run.length >= 2) { out.push(run.join("")); i = j; continue; }
    out.push(toks[i]); i++;
  }
  return out.join(" ");
}

/** Batch number from a regional-language utterance. The normal reading comes first and is used whenever it
 *  finds a batch (digits, digit words and native digits are all read there, with the usual O/0 flags).
 *  Only when it cannot, round-number words are turned into digits and it is read again
 *  ("இருநூற்று ஐம்பது TTF 014" -> 250TTF014). The transcript stays exactly as heard; the screen always shows
 *  the candidate for the user to confirm or edit before anything is checked. */
export function extractRegionalBatch(text: string): SpokenBatch {
  const plain = extractSpokenBatch(text, false);
  if (plain.status === "ok" || plain.status === "ambiguous") return plain;
  const converted = numbersToDigits(text);
  if (converted === text) return plain;
  const again = extractSpokenBatch(converted, false);
  return again.status === "ok" || again.status === "ambiguous" ? { ...again, transcript: plain.transcript } : plain;
}
