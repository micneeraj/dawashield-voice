// Every AMBER explanation paragraph must exist in all five regional dictionaries, so a Punjabi,
// Gujarati, Marathi, Kannada or Tamil user never gets English where the app is explaining what is uncertain.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compile, REGIONAL, translateText } from "../src/lib/i18n";
import { explain } from "../src/content/templates";
import { CLIPS } from "../src/content/messages";
import type { AlertRecord, MatchReason } from "../src/lib/types";

const recs: AlertRecord[] = JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
const rec = recs.find((r) => r.batchNorm === "P03524")!;
const REASONS: MatchReason[] = ["company-unconfirmed", "possible-company", "batch-other-company", "batch-other-name", "name-no-batch", "near-batch", "partial-batch", "other-batches"];
const dict = (l: string) => JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8"));
const paras = (reason: MatchReason) => explain({ level: "AMBER", reason, records: [rec] }, { batch: "P03524", reason }, "en");

// Words that legitimately stay Latin: product/brand text and record values shown inside the sentence.
const ALLOWED = /CDSCO|Mfd\.? by|B\.No\.|P03524|Pantoprazole|tablets|IP|Spansules|formulations|India|Pvt\.?Ltd|January|2025|[A-Z]\d+/g;
const leftoverLatin = (s: string) => (s.replace(ALLOWED, "").match(/[A-Za-z]{2,}/g) ?? []);

describe.each(REGIONAL)("%s: amber explanations are translated", (l) => {
  const c = compile(dict(l));
  it("every paragraph of every amber reason has a translation", () => {
    for (const reason of REASONS) for (const p of paras(reason)) {
      const t = translateText(p, c);
      expect(t, `${l} ${reason}: ${p}`).not.toBe(p);
      expect(leftoverLatin(t), `${l} ${reason}: ${t}`).toEqual([]);
    }
  });
  it("keeps the three distinctions apart: missing manufacturer, missing batch, fuzzy batch", () => {
    const tr = (r: MatchReason) => paras(r).map((p) => translateText(p, c));
    const miss = tr("company-unconfirmed"), noBatch = tr("name-no-batch"), fuzzy = tr("near-batch");
    // each case has its own sentences: no paragraph is shared between them
    for (const a of [miss, noBatch, fuzzy]) for (const b of [miss, noBatch, fuzzy]) if (a !== b) for (const p of a) if (a !== fuzzy && b !== fuzzy) expect(b).not.toContain(p);
    for (const p of [...miss, ...noBatch]) expect(fuzzy).not.toContain(p);
    // the exact-batch text carries the fuzzy template's opposite: it must not reuse the fuzzy sentence
    expect(miss[0]).not.toBe(fuzzy[0]);
    expect(noBatch[1]).not.toBe(miss[1]);
  });
  it("every translated sentence keeps its placeholders", () => {
    const d = dict(l) as { patterns: [string, string][] };
    for (const [en, tr] of d.patterns) for (const ph of en.match(/\{\d+\}/g) ?? []) expect(tr).toContain(ph);
  });
  it("the spoken amber clips are in this language and each reason has its own clip", () => {
    const clips = (dict(l) as { clips: Record<string, string> }).clips;
    const keys = CLIPS.map((x) => x.clip).filter((k) => k.startsWith("amber_"));
    for (const k of keys) {
      expect(clips[k], `${l} ${k}`).toBeTruthy();
      expect(/[A-Za-z]{4,}/.test(clips[k]), `${l} ${k} has English words`).toBe(false);
    }
    expect(new Set(keys.map((k) => clips[k])).size).toBe(keys.length);
  });
});
