import { describe, expect, it } from "vitest";
import { settleFast } from "../src/lib/settle";

const after = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

describe("waiting for the two photo reads", () => {
  it("takes both when both are quick", async () => {
    const r = await settleFast([after(5, "a"), after(15, "b")], 100, 500);
    expect(r.map((x) => x.status)).toEqual(["fulfilled", "fulfilled"]);
  });
  it("does not wait for a stalled second read", async () => {
    const r = await settleFast([after(5, "a"), new Promise<string>(() => {})], 30, 5000);
    expect(r.map((x) => x.status)).toEqual(["fulfilled", "rejected"]);
  });
  it("keeps waiting when the quick one failed", async () => {
    const r = await settleFast([Promise.reject(new Error("429")), after(60, "b")], 10, 500);
    expect(r[1]).toEqual({ status: "fulfilled", value: "b" });
  });
  it("gives up when nobody answers", async () => {
    const r = await settleFast([new Promise<string>(() => {})], 10, 30);
    expect(r[0].status).toBe("rejected");
  });
});
