import { describe, expect, it } from "vitest";
import { matchMedicine, lookAlikes } from "../src/lib/match";
import type { AlertRecord } from "../src/lib/types";

const rec = (batch: string) => ({ id: "t", type: "NSQ", name: "Metformin Tablets IP 500 mg", brand: "", batch, batchNorm: batch, manufacturer: "USV Private Limited", manufacturerName: "USV Private Limited", month: "2026-11" }) as AlertRecord;

describe("look-alike characters in a batch", () => {
  it("names the characters to check on the strip, once each, in order", () => {
    expect(lookAlikes("IL11O82")).toEqual(["I", "1", "O", "8"]);
    expect(lookAlikes("KM47X")).toEqual([]);
  });
  for (const [listed, read] of [["IL11O82", "IL11082"], ["IL11082", "IL11O82"], ["B5I0", "85IO"], ["S8", "58"]]) {
    for (const extra of [{}, { name: "Cetirizine", manufacturer: "Cipla Ltd" }]) {
      it(`${read} when ${listed} is flagged is AMBER, never GREY ${JSON.stringify(extra)}`, () => {
        const r = matchMedicine({ batch: read, ...extra }, [rec(listed)]);
        expect(r.level).toBe("AMBER");
        expect(r.records.length).toBe(1);
      });
    }
  }
  it("a batch with no look-alike version on the list stays GREY", () => {
    expect(matchMedicine({ batch: "IL11O99" }, [rec("IL11O82")]).level).toBe("GREY");
  });
});
