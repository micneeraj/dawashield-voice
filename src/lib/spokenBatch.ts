// Batch number from speech. Plain code, no AI, no CDSCO lookup.
//
// The extractor never corrects, guesses or transliterates. It only:
//   - finds the batch words that follow a "batch" keyword (English, Hindi or Punjabi; "B.No.", "B N O"),
//   - turns spelled-out digits ("zero", "oh", "शून्य") and letter names ("tee", "tea", "eff") into characters,
//     including the word forms iPhone dictation writes ("two five one tea tea eff zero one four"),
//   - flags characters that speech recognition often confuses (O/0, I/1, B/8, S/5),
//   - reports "incomplete" when the batch cannot be read with certainty.
// The user always sees the transcript and an editable candidate, and must confirm
// before any check runs. Matching never happens here.

export type SpokenBatchStatus = "ok" | "ambiguous" | "incomplete" | "none";

export interface SpokenBatch {
  /** The speech transcript exactly as heard. */
  transcript: string;
  /** Candidate batch number (editable by the user). Empty when none was heard. */
  candidate: string;
  /** Characters the user must check against the strip (index in candidate). */
  ambiguous: { index: number; char: string }[];
  status: SpokenBatchStatus;
}

/** Characters that speech recognition often mixes up with one another. */
export const AMBIGUOUS = new Set(["O", "0", "I", "1", "B", "8", "S", "5"]);

// "B.No." as printed, said or dictated: "B.No.", "B No", "BNO", "B N O", "B. N. O."; Hindi "बी एन ओ", "बी नो".
const KEYWORD = /(?:^|[\s,.;:!?])(batch|b\s*\.?\s*n\s*\.?\s*o\.?|lot|बैच|बी\s*\.?\s*एन\s*\.?(?:\s*ओ\.?)?|बी\s*\.?\s*नो|ਬੈਚ|ਲਾਟ)(?=$|[\s,.;:!?])/i;
const FILLER = new Set(["number", "no", "num", "is", "hai", "है", "नंबर", "नम्बर", "ਨੰਬਰ", "ਹੈ"]);

// Spoken number words, letter names and "double" in the 7 app languages. Keys are normalised with nk()
// (NFC, no nukta or zero-width joiners, lower case), so the same word typed or heard with minor
// Unicode differences still matches. Exact words only: nothing is guessed from a sound-alike.
const nk = (s: string) => s.normalize("NFC").replace(/[\u093C\u0A3C\u200C\u200D]/g, "").toLowerCase();

const DIGIT_WORDS: [string, string][] = [
  ["zero", "0"], ["oh", "0"], ["शून्य", "0"], ["ज़ीरो", "0"], ["ਸਿਫ਼ਰ", "0"], ["ਸਿਫਰ", "0"], ["ਜ਼ੀਰੋ", "0"], ["શૂન્ય", "0"], ["ಸೊನ್ನೆ", "0"], ["ಶೂನ್ಯ", "0"], ["பூஜ்யம்", "0"], ["சுழி", "0"],
  ["one", "1"], ["won", "1"], ["एक", "1"], ["ਇੱਕ", "1"], ["ਇਕ", "1"], ["એક", "1"], ["ಒಂದು", "1"], ["ஒன்று", "1"],
  ["two", "2"], ["to", "2"], ["too", "2"], ["दो", "2"], ["दोन", "2"], ["ਦੋ", "2"], ["બે", "2"], ["ಎರಡು", "2"], ["இரண்டு", "2"],
  ["three", "3"], ["तीन", "3"], ["ਤਿੰਨ", "3"], ["ત્રણ", "3"], ["ಮೂರು", "3"], ["மூன்று", "3"],
  ["four", "4"], ["for", "4"], ["चार", "4"], ["ਚਾਰ", "4"], ["ચાર", "4"], ["ನಾಲ್ಕು", "4"], ["நான்கு", "4"],
  ["five", "5"], ["पाँच", "5"], ["पांच", "5"], ["पाच", "5"], ["ਪੰਜ", "5"], ["પાંચ", "5"], ["ಐದು", "5"], ["ஐந்து", "5"],
  ["six", "6"], ["छह", "6"], ["छः", "6"], ["छ", "6"], ["सहा", "6"], ["ਛੇ", "6"], ["છ", "6"], ["ಆರು", "6"], ["ஆறு", "6"],
  ["seven", "7"], ["सात", "7"], ["ਸੱਤ", "7"], ["સાત", "7"], ["ಏಳು", "7"], ["ஏழு", "7"],
  ["eight", "8"], ["आठ", "8"], ["ਅੱਠ", "8"], ["આઠ", "8"], ["ಎಂಟು", "8"], ["எட்டு", "8"],
  ["nine", "9"], ["नौ", "9"], ["नऊ", "9"], ["ਨੌਂ", "9"], ["ਨੌ", "9"], ["નવ", "9"], ["ಒಂಬತ್ತು", "9"], ["ஒன்பது", "9"],
  // English digit names as Hindi / Marathi dictation writes them ("ज़ीरो वन फोर" = 014).
  ["वन", "1"], ["टू", "2"], ["थ्री", "3"], ["फोर", "4"], ["फ़ोर", "4"], ["फाइव", "5"], ["फ़ाइव", "5"], ["सिक्स", "6"], ["सेवन", "7"], ["एट", "8"], ["नाइन", "9"],
];

// Letter names as spoken in each language. Recognition can mix up letters, so these are flagged for a check like single letters.
const LETTER_WORDS: [string, string][] = [
  ["tee", "T"], ["tea", "T"], ["ti", "T"], ["ef", "F"], ["eff", "F"], ["bee", "B"], ["be", "B"], ["see", "C"], ["sea", "C"], ["dee", "D"], ["ee", "E"],
  ["aitch", "H"], ["ay", "A"], ["jay", "J"], ["kay", "K"], ["el", "L"], ["em", "M"], ["en", "N"], ["pee", "P"], ["cue", "Q"], ["are", "R"],
  ["ess", "S"], ["you", "U"], ["vee", "V"], ["ex", "X"], ["why", "Y"], ["zed", "Z"], ["zee", "Z"],
  // Hindi
  ["टी", "T"], ["एफ", "F"], ["बी", "B"], ["सी", "C"], ["डी", "D"], ["ई", "E"], ["एच", "H"], ["ए", "A"], ["जे", "J"], ["के", "K"], ["एल", "L"], ["एम", "M"], ["एन", "N"], ["पी", "P"], ["क्यू", "Q"], ["आर", "R"], ["एस", "S"], ["यू", "U"], ["वी", "V"], ["डब्ल्यू", "W"], ["एक्स", "X"], ["वाई", "Y"], ["जेड", "Z"],
  // Punjabi
  ["ਟੀ", "T"], ["ਐਫ", "F"], ["ਐੱਫ", "F"], ["ਬੀ", "B"], ["ਸੀ", "C"], ["ਡੀ", "D"], ["ਈ", "E"], ["ਐਚ", "H"], ["ਐੱਚ", "H"], ["ਏ", "A"], ["ਜੇ", "J"], ["ਕੇ", "K"], ["ਐਲ", "L"], ["ਐਮ", "M"], ["ਐਨ", "N"], ["ਪੀ", "P"], ["ਕਿਊ", "Q"], ["ਆਰ", "R"], ["ਐਸ", "S"], ["ਯੂ", "U"], ["ਵੀ", "V"], ["ਡਬਲਯੂ", "W"], ["ਐਕਸ", "X"], ["ਵਾਈ", "Y"], ["ਜ਼ੈੱਡ", "Z"], ["ਜ਼ੈਡ", "Z"],
  // Gujarati
  ["ટી", "T"], ["એફ", "F"], ["બી", "B"], ["સી", "C"], ["ડી", "D"], ["ઈ", "E"], ["એચ", "H"], ["એ", "A"], ["જે", "J"], ["કે", "K"], ["એલ", "L"], ["એમ", "M"], ["એન", "N"], ["પી", "P"], ["ક્યૂ", "Q"], ["આર", "R"], ["એસ", "S"], ["યુ", "U"], ["વી", "V"], ["ડબલ્યુ", "W"], ["એક્સ", "X"], ["વાય", "Y"], ["ઝેડ", "Z"],
  // Marathi
  ["टी", "T"], ["एफ", "F"], ["बी", "B"], ["सी", "C"], ["डी", "D"], ["ई", "E"], ["एच", "H"], ["ए", "A"], ["जे", "J"], ["के", "K"], ["एल", "L"], ["एम", "M"], ["एन", "N"], ["पी", "P"], ["क्यू", "Q"], ["आर", "R"], ["एस", "S"], ["यू", "U"], ["व्ही", "V"], ["डब्ल्यू", "W"], ["एक्स", "X"], ["वाय", "Y"], ["झेड", "Z"],
  // Kannada
  ["ಟಿ", "T"], ["ಎಫ್", "F"], ["ಬಿ", "B"], ["ಸಿ", "C"], ["ಡಿ", "D"], ["ಇ", "E"], ["ಎಚ್", "H"], ["ಎ", "A"], ["ಜೆ", "J"], ["ಕೆ", "K"], ["ಎಲ್", "L"], ["ಎಂ", "M"], ["ಎನ್", "N"], ["ಪಿ", "P"], ["ಕ್ಯೂ", "Q"], ["ಆರ್", "R"], ["ಎಸ್", "S"], ["ಯು", "U"], ["ವಿ", "V"], ["ಡಬ್ಲ್ಯು", "W"], ["ಎಕ್ಸ್", "X"], ["ವೈ", "Y"], ["ಝೆಡ್", "Z"],
  // Tamil ("டி" is the T name, "டீ" the D name)
  ["டி", "T"], ["எஃப்", "F"], ["எஃப", "F"], ["பி", "B"], ["சி", "C"], ["டீ", "D"], ["ஈ", "E"], ["ஏச்", "H"], ["ஏ", "A"], ["ஜே", "J"], ["கே", "K"], ["எல்", "L"], ["எம்", "M"], ["என்", "N"], ["பீ", "P"], ["கியூ", "Q"], ["ஆர்", "R"], ["எஸ்", "S"], ["யூ", "U"], ["வி", "V"], ["டபிள்யூ", "W"], ["டபுள்யூ", "W"], ["எக்ஸ்", "X"], ["வை", "Y"], ["இசட்", "Z"],
];

/** "double" / "डबल" / "ਡਬਲ" / "ડબલ" / "ಡಬಲ್" / "டபுள்": the next single character is said twice. */
const DOUBLE_WORDS = ["double", "डबल", "ਡਬਲ", "ડબલ", "ಡಬಲ್", "டபுள்"];

const WORD_DIGITS = new Map(DIGIT_WORDS.map(([w, c]) => [nk(w), c]));
/** The digit a spoken number word stands for ("six", "ஆறு", "छह" -> "6"), or undefined. Exact words only. */
export const digitOfWord = (tok: string): string | undefined => WORD_DIGITS.get(nk(tok));
/** Same normalisation the number words use (NFC, no nukta / joiners, lower case). */
export const normaliseWord = nk;
const LETTERS = new Map(LETTER_WORDS.map(([w, c]) => [nk(w), c]));
const DOUBLE = new Set(DOUBLE_WORDS.map(nk));
const FILLER_KEYS = new Set([...FILLER].map(nk));

/** Digits written in any of the 7 scripts (Devanagari, Gurmukhi, Gujarati, Kannada, Tamil), e.g. "२५१". */
const NATIVE_ZERO: [number, number][] = [[0x966, 0x96f], [0xa66, 0xa6f], [0xae6, 0xaef], [0xce6, 0xcef], [0xbe6, 0xbef]];
function nativeDigits(tok: string): string | null {
  let out = "";
  for (const ch of tok) {
    const cp = ch.codePointAt(0) ?? 0;
    const hit = NATIVE_ZERO.find(([a, b]) => cp >= a && cp <= b);
    if (!hit) return null;
    out += String(cp - hit[0]);
  }
  return out || null;
}

/** The medicine part of an utterance: everything before the batch keyword ("Dolo batch 251TTF014" -> "Dolo").
 *  Without a keyword, or when the keyword starts the utterance, the whole transcript is the medicine part. */
export function medicinePhrase(transcript: string): string {
  const m = transcript.match(KEYWORD);
  if (!m || m.index === undefined || m.index === 0) return transcript;
  return transcript.slice(0, m.index).trim() || transcript;
}

/** One spoken token -> the characters it stands for, or null when it cannot be part of a batch.
 *  Accepted: digits and number words in the 7 languages, digits in any script, letter names in any
 *  language, a single Latin letter, codes with a digit ("251TTF014"), or an uppercase acronym of up to
 *  4 letters ("TTF"). A lowercase English word ("expiry") is never turned into batch characters. */
function tokenChars(tok: string): { chars: string; fromSpeech: boolean } | null {
  const k = nk(tok);
  const w = WORD_DIGITS.get(k);
  if (w !== undefined) return { chars: w, fromSpeech: false };
  const l = LETTERS.get(k);
  if (l !== undefined) return { chars: l, fromSpeech: true };
  const native = nativeDigits(tok);
  if (native) return { chars: native, fromSpeech: false };
  if (!/^[A-Za-z0-9]+$/.test(tok)) return null;
  const acronym = tok === tok.toUpperCase() && tok.length <= 4;
  if (!/[0-9]/.test(tok) && !acronym && tok.length !== 1) return null;
  return { chars: tok.toUpperCase(), fromSpeech: true };
}

/**
 * Extract the batch from one speech transcript.
 * `requireKeyword` true: the batch must follow "batch" (used for a full sentence like "Dolo batch 251TTF014").
 * `requireKeyword` false: the whole utterance is the batch (used when the app asks for the batch). When it
 *   says "batch" / "B.No." first ("Batch number 251 TTF 014"), only the words after it are the batch.
 *   Either way every word must be readable: one unclear word makes it incomplete (manual entry).
 */
export function extractSpokenBatch(transcript: string, requireKeyword = true): SpokenBatch {
  const text = transcript.trim();
  const base = { transcript: text, candidate: "", ambiguous: [] as { index: number; char: string }[] };
  if (!text) return { ...base, status: "none" };

  let tail = text;
  const m = text.match(KEYWORD);
  const keyed = !!m && m.index !== undefined;
  if (keyed) tail = text.slice(m.index! + m[0].length);
  else if (requireKeyword) return { ...base, status: "none" };

  // Read tokens after the keyword. A word that cannot be part of a batch ends it (keyword mode),
  // or makes the batch incomplete (whole-utterance mode: nothing unclear is silently dropped).
  const tokens = tail.split(/[\s,.;:!?\-/]+/).filter(Boolean);
  const parts: { chars: string; fromSpeech: boolean }[] = [];
  let repeat = false;
  let unclear = false;
  for (const tok of tokens) {
    if (!parts.length && !repeat && FILLER_KEYS.has(nk(tok))) continue; // "batch number is 251..."
    if (DOUBLE.has(nk(tok))) { if (repeat) { unclear = true; break; } repeat = true; continue; }
    const c = tokenChars(tok);
    if (!c || (repeat && c.chars.length !== 1)) {
      if (requireKeyword) break;
      unclear = true;
      break;
    }
    parts.push(repeat ? { chars: c.chars + c.chars, fromSpeech: c.fromSpeech } : c);
    repeat = false;
  }
  if (unclear || repeat) return { ...base, status: "incomplete" }; // unclear or dangling: manual entry, never a guess

  if (!parts.length) return { ...base, status: keyed ? "incomplete" : "none" };
  const candidate = parts.map((p) => p.chars).join("");
  const digits = (candidate.match(/[0-9]/g) ?? []).length;
  if (candidate.length < 4 || digits < 1) return { ...base, candidate, status: "incomplete" };

  // Flag characters that could be confused. Spelled digit words are exact and are not flagged.
  const ambiguous: { index: number; char: string }[] = [];
  let pos = 0;
  for (const p of parts) {
    for (const ch of p.chars) {
      if (p.fromSpeech && AMBIGUOUS.has(ch)) ambiguous.push({ index: pos, char: ch });
      pos++;
    }
  }

  return { transcript: text, candidate, ambiguous, status: ambiguous.length ? "ambiguous" : "ok" };
}
