// Regression: exact-batch AMBER must never use fuzzy / one-character wording,
// and the CDSCO line-wrap artifact "Pantoprazol e" is repaired for display only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchMedicine, searchNames } from "../src/lib/match";
import { explain, templateKind } from "../src/content/templates";
import { displayName } from "../src/lib/displayName";
import { demoInputs } from "../src/lib/demo";
import { compareFields } from "../src/lib/why";
import type { AlertRecord } from "../src/lib/types";

const recs: AlertRecord[] = JSON.parse(readFileSync("public/data/nsq.json", "utf8"));
const FUZZY = /similar|not exactly|one character|मिलती-जुलती|एक अक्षर/i;
const text = (input: Parameters<typeof matchMedicine>[0], lang: "en" | "hi" = "en") => {
  const r = matchMedicine(input, recs);
  return { r, t: explain(r, input, lang).join(" ") };
};

describe("Pantoprazole P03524 without manufacturer", () => {
  it("is AMBER company-unconfirmed and explains the missing manufacturer, with no fuzzy wording", () => {
    for (const lang of ["en", "hi"] as const) {
      const { r, t } = text({ name: "Pantoprazole", batch: "P03524" }, lang);
      expect(r.level).toBe("AMBER");
      expect(r.reason).toBe("company-unconfirmed");
      expect(templateKind(r)).toBe("amber-exact");
      expect(t).not.toMatch(FUZZY);
      expect(t).toMatch(lang === "en" ? /exactly matches batch P03524/ : /पूरी तरह मिलता है/);
      expect(t).toMatch(lang === "en" ? /No manufacturer was entered/ : /कंपनी का नाम नहीं डाला गया/);
      expect(t).toContain("Pantoprazole tablets IP");
      expect(t).not.toContain("Pantoprazol e");
    }
  });
  it("with the manufacturer is still RED exact (unchanged)", () => {
    expect(text({ name: "Pantoprazole", batch: "P03524", manufacturer: "Spansules Formulations" }).r).toMatchObject({ level: "RED", reason: "exact" });
  });
  it("with a clearly different company is exact-batch AMBER, no fuzzy wording", () => {
    const { r, t } = text({ name: "Pantoprazole", batch: "P03524", manufacturer: "Cipla" });
    expect(r.reason).toBe("batch-other-company");
    expect(t).not.toMatch(FUZZY);
    expect(t).toMatch(/different company/);
  });
});

describe("genuine fuzzy and incomplete matches keep their own wording", () => {
  it("one character off (P03525) is near-batch with the one-character wording", () => {
    const { r, t } = text({ name: "Pantoprazole", batch: "P03525" });
    expect(r.reason).toBe("near-batch");
    expect(templateKind(r)).toBe("amber-possible");
    expect(t).toMatch(/one character/);
  });
  it("no batch at all asks for the batch, never says 'one character'", () => {
    const { r, t } = text({ name: "Pantoprazole" });
    expect(r.reason).toBe("name-no-batch");
    expect(t).not.toMatch(FUZZY);
    expect(t).toMatch(/did not enter a batch number/);
  });
  it("every exact-batch AMBER reason avoids fuzzy wording in both languages", () => {
    const rec = recs.find((x) => x.batchNorm === "P03524")!;
    for (const reason of ["possible-company", "company-unconfirmed", "batch-other-company", "batch-other-name"] as const) {
      for (const lang of ["en", "hi"] as const) {
        const t = explain({ level: "AMBER", reason, records: [rec] }, { batch: "P03524" }, lang).join(" ");
        expect(t, `${reason}/${lang}`).not.toMatch(FUZZY);
      }
    }
  });
});

describe("display name repair (display only)", () => {
  it("repairs the CDSCO line-wrap artifacts", () => {
    expect(displayName("Pantoprazol e tablets IP")).toBe("Pantoprazole tablets IP");
    expect(displayName("PANTOPRAZO LE GASTRO- RESISTANT TABLETS IP 40mg (Pentowok)")).toBe("PANTOPRAZOLE GASTRO- RESISTANT TABLETS IP 40mg (Pentowok)");
    expect(displayName("RABEPRAZOL E TABLETS IP")).toBe("RABEPRAZOLE TABLETS IP");
    expect(displayName("Paradolo 500 [Paracetam ol Tab IP 500 mg]")).toBe("Paradolo 500 [Paracetamol Tab IP 500 mg]");
  });
  it("never touches correct names or real two-word names", () => {
    for (const n of ["Pantoprazole Tablets IP", "Vitamin E Capsules", "Paracetamol Tablets IP 500 mg", "Dolo 650", ""]) expect(displayName(n)).toBe(n);
  });
  it("only joins letters: lowercase-insensitive text is the same, apart from removed spaces", () => {
    for (const r of recs) expect(displayName(r.name).replace(/ /g, "")).toBe(r.name.replace(/ /g, ""));
  });
  it("leaves the source record, ID and batch untouched", () => {
    const r = recs.find((x) => x.batchNorm === "P03524")!;
    expect(r).toMatchObject({ id: "d10b061c1d54", name: "Pantoprazol e tablets IP", batch: "P03524" });
    expect(compareFields({ name: "Pantoprazole", batch: "P03524" }, r)[0].record).toBe("Pantoprazole tablets IP");
    expect(r.name).toBe("Pantoprazol e tablets IP");
  });
  it("demo cards still offer P03524 with the record's own name, labelled 'Pantoprazole'", () => {
    const d = demoInputs(recs).find((x) => x.batch === "P03524")!;
    expect(d.short).toBe("Pantoprazole");
    expect(d.name).toBe("Pantoprazol e tablets IP");
    expect(matchMedicine(d, recs)).toMatchObject({ level: "RED", reason: "exact" });
  });
  it("autocomplete no longer suggests the broken spelling", () => {
    const s = searchNames("Pantopra", recs, [], 10);
    expect(s.length).toBeGreaterThan(0);
    expect(s.some((x) => /Pantoprazol e|PANTOPRAZO LE/.test(x))).toBe(false);
  });
});
