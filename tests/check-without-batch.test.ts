// "Check without batch" on the voice batch step: the path that existed before the UI fixes
// (tag pre-ui-fixes, then labelled "Can't find batch") must still run the same check and reach
// the same result: the medicine name alone, no batch, through runCheck -> matchMedicine.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import nsq from "../public/data/nsq.json";
import { matchMedicine } from "../src/lib/match";
import type { AlertRecord } from "../src/lib/types";

const records = nsq as unknown as AlertRecord[];
const voice = readFileSync(new URL("../src/screens/Voice.tsx", import.meta.url), "utf8");

describe("check without batch (voice batch step)", () => {
  it("the button runs exactly the pre-fix call: runCheck({ name, ...spoken() })", () => {
    const line = voice.split("\n").find((l) => l.includes('data-testid="check-without-batch"'));
    expect(line).toBeDefined();
    expect(line).toContain("onClick={() => runCheck({ name, ...spoken() })}");
    expect(line).toContain('variant="secondary"');
  });

  it("sits right after the keypad button in the same group, both full buttons (min 56px via .tap)", () => {
    const i = voice.indexOf('data-testid="cant-find-batch"');
    const j = voice.indexOf('data-testid="check-without-batch"');
    expect(i).toBeGreaterThan(-1);
    expect(j).toBeGreaterThan(i);
    expect(voice.slice(i, j)).not.toContain("</div>"); // same group, one right after the other
  });

  it("reaches the same result as before: AMBER, name with no batch", () => {
    const spoken = {
      readSource: "device" as const,
      understood: { via: "speech" as const, heard: "dolo", items: [{ label: { hi: "दवा", en: "Medicine" }, value: "Dolo 650" }] },
      aiSteps: [],
    };
    const viaVoice = matchMedicine({ name: "Dolo 650", ...spoken }, records);
    const plain = matchMedicine({ name: "Dolo 650" }, records);
    expect(viaVoice.level).toBe("AMBER");
    expect(viaVoice.reason).toBe("name-no-batch");
    expect(viaVoice.level).toBe(plain.level);
    expect(viaVoice.reason).toBe(plain.reason);
    expect(viaVoice.records.map((r) => r.id)).toEqual(plain.records.map((r) => r.id));
  });
});
