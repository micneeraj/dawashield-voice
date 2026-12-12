// Regional (Tamil) voice, the parts that can be tested without a microphone or Gemini:
// a correct Tamil transcript must reach the right medicine and must never be rejected by the echo guard.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { getDictionary } from "../src/lib/dictionary";
import { matchSpoken } from "../src/lib/phonetic";
import { medicinePhrase } from "../src/lib/spokenBatch";
import { isOwnPrompt, promptTexts } from "../src/lib/voiceFlow";
import { transliterateName } from "../src/lib/indic";
import { COMMON_MEDICINES } from "../src/content/common-medicines";
import { geminiAudioMime, pickMime } from "../src/lib/recorder";

vi.mock("../src/lib/firebase", () => ({ ai: {}, CLOUD_MODEL: "x", TRANSCRIBE_MODEL: "y" }));
const { transcribePrompt } = await import("../src/lib/ai");

const recs = JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
const ta = JSON.parse(readFileSync("public/i18n/ta.json", "utf8")) as { clips: Record<string, string> };
const prompts = promptTexts("ta", ta.clips);
const first = (t: string) => matchSpoken(medicinePhrase(t), getDictionary(recs), 4)[0]?.entry.name;

describe("a correct Tamil transcript finds the medicine", () => {
  it.each(["டோலோ 650", "டோலோ650", "டோலோ", "டொலோ 650", "டோலோ அறுநூற்று ஐம்பது", "டோலோ ஆறு ஐம்பது"])("Dolo: %s", (t) => expect(first(t)).toBe("Dolo 650"));
  it.each(["அமாக்ஸிசிலின்", "அமோக்ஸிசிலின்", "அமாக்சிசிலின்", "அமொக்ஸிசிலின்", "அமோக்சிசிலின் 500"])("Amoxicillin: %s", (t) => expect(first(t)).toBe("Amoxicillin"));
  it("the Latin spelling Gemini may return for a brand also works", () => {
    expect(first("Dolo 650")).toBe("Dolo 650");
    expect(first("Amoxicillin")).toBe("Amoxicillin");
  });
});

describe("the echo guard never rejects a Tamil medicine name", () => {
  it("none of the common medicines, written in Tamil script, is taken for the app's own prompt", () => {
    const rejected: string[] = [];
    let tested = 0;
    for (const n of COMMON_MEDICINES) {
      const tr = transliterateName(n, "ta");
      if (!tr || tr === n) continue;
      tested++;
      if (isOwnPrompt(tr, prompts)) rejected.push(`${n} -> ${tr}`);
    }
    expect(tested).toBeGreaterThan(50);
    expect(rejected).toEqual([]);
  });
  it("but the app's own Tamil prompt is still caught", () => {
    expect(isOwnPrompt(ta.clips["ask_name"], prompts)).toBe(true);
  });
});

describe("what is sent to Gemini for Tamil", () => {
  it("asks for Tamil script and transcription only", () => {
    const p = transcribePrompt("ta");
    expect(p).toMatch(/Tamil words in Tamil script/);
    expect(p).toMatch(/Do not translate/);
  });
  it("Chrome's recording type goes to Gemini as audio/webm, Safari's as audio/mp4", () => {
    expect(pickMime((t) => t === "audio/webm;codecs=opus" || t === "audio/webm")).toBe("audio/webm;codecs=opus");
    expect(geminiAudioMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(geminiAudioMime("audio/mp4")).toBe("audio/mp4");
  });
});
