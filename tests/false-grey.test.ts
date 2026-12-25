// GREY means "we checked the current official list and found nothing". If we could not
// check (no list, or a list too old), the answer is "Could not check", never GREY.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchMedicine } from "../src/lib/match";
import { dataWarning, gate, shownCheck } from "../src/lib/freshness";
import { ACTION, NO_DATA, actionKey, spokenClip } from "../src/content/messages";
import { cabinetSummary } from "../src/lib/cabinet";
import type { AlertRecord, DatasetMeta } from "../src/lib/types";

const records = JSON.parse(readFileSync("public/data/nsq.json", "utf8")) as AlertRecord[];
const today = new Date("2026-12-26T10:00:00+05:30");
const meta = (lastChecked?: string) => ({ lastChecked, failed: [], latestMonth: "2026-11" }) as unknown as DatasetMeta;
const fresh = meta("2026-12-25"), old = meta("2026-11-25");
const made = { batch: "ZZQX90817" };
const item = (level: "GREY" | "RED", reason = "none") => ({ name: "x", batch: "ZZQX90817", addedAt: "", lastCheck: { level, reason: reason as never, recordIds: [], version: "v", at: "2026-12-25" } });

describe("never GREY when the check could not be done", () => {
  it("no list on the phone (loading, failed download or empty)", () => {
    const r = matchMedicine(made, []);
    expect(r).toMatchObject({ level: "UNREADABLE", reason: "no-data" });
    expect(actionKey(r.level, r.reason)).toBe("NO_DATA");
    expect(spokenClip(r.level, r.reason)).toBe("error");
  });
  it("a stale list turns GREY into could-not-check", () => {
    expect(matchMedicine(made, records).level).toBe("GREY");
    expect(gate(matchMedicine(made, records), old, today)).toMatchObject({ level: "UNREADABLE", reason: "no-data" });
    expect(gate(matchMedicine(made, records), null, today).reason).toBe("no-data");
    expect(gate(matchMedicine(made, records), fresh, today).level).toBe("GREY");
  });
  it("a real alert is still shown from a stale list", () => {
    const red = matchMedicine({ name: "Telmisartan 40mg", batch: "251TTF014", manufacturer: "Swiss Garnier" }, records);
    expect(gate(red, old, today).level).toBe("RED");
  });
  it("more than 7 days, or no date, is stale", () => {
    expect(dataWarning(meta("2026-12-20"), today)).toBeNull();
    expect(dataWarning(meta("2026-12-17"), today)).toBe("stale");
    expect(dataWarning(meta(), today)).toBe("stale");
  });
  it("saved medicines: never checked or stale GREY is not shown as GREY", () => {
    expect(shownCheck(undefined, fresh, today)).toEqual({ level: "UNREADABLE", reason: "no-data" });
    expect(shownCheck(item("GREY").lastCheck, old, today).reason).toBe("no-data");
    expect(shownCheck(item("GREY").lastCheck, fresh, today).level).toBe("GREY");
    expect(shownCheck(item("RED", "exact").lastCheck, old, today).level).toBe("RED");
  });
  it("could-not-check is not counted as an alert", () => {
    const s = cabinetSummary([{ ...item("GREY"), lastCheck: { ...item("GREY").lastCheck, level: "UNREADABLE" as never, reason: "no-data" as never } }], today);
    expect(s.flagged).toEqual([]);
  });
  it("says it in all 7 languages", () => {
    expect(NO_DATA.title.en).toBe("Could not check right now, please try again.");
    expect(NO_DATA.title.hi).toContain("दोबारा");
    expect(ACTION.NO_DATA.en).toContain("try again");
    for (const l of ["pa", "gu", "mr", "kn", "ta"]) {
      const d = JSON.parse(readFileSync(`public/i18n/${l}.json`, "utf8"));
      for (const s of [NO_DATA.title.en, NO_DATA.word.en, NO_DATA.body.en, ACTION.NO_DATA.en]) expect(d.exact[s], `${l}: ${s}`).toBeTruthy();
      expect(d.clips.error, l).toBeTruthy();
    }
  });
});
