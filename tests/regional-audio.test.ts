// Every language whose index.json voice is "sarvam", "gemini" or "azure" must ship an mp3
// for every key in its "clips" object. Otherwise the app plays silence for that clip.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const index = JSON.parse(readFileSync(join(root, "public/i18n/index.json"), "utf8")) as {
  langs: Record<string, { voice?: string }>;
};

const PRERECORDED = new Set(["sarvam", "gemini", "azure"]);
const pre = Object.entries(index.langs).filter(([, v]) => PRERECORDED.has(v.voice ?? ""));

describe("pre-recorded voice clips", () => {
  it("at least one language uses pre-recorded clips", () => {
    expect(pre.length).toBeGreaterThan(0);
  });

  for (const [lang] of pre) {
    it(`${lang}: every clip key has an mp3`, () => {
      const dict = JSON.parse(readFileSync(join(root, `public/i18n/${lang}.json`), "utf8")) as {
        clips: Record<string, string>;
      };
      const missing = Object.keys(dict.clips).filter(
        (k) => !existsSync(join(root, `public/audio/${lang}/${k}.mp3`)),
      );
      expect(missing).toEqual([]);
    });
  }
});
