import type { DatasetMeta, Level, MatchReason, MatchResult } from "./types";

/** The list is refreshed daily; after a week without a successful refresh we no longer say "no alert". */
export const STALE_DAYS = 7;

export function dataWarning(meta: DatasetMeta | null | undefined, today = new Date()): "stale" | null {
  const checked = meta?.lastChecked ? Date.parse(meta.lastChecked) : NaN;
  return !Number.isFinite(checked) || (today.getTime() - checked) / 86400e3 > STALE_DAYS ? "stale" : null;
}

/** A fresh result: GREY from a stale list becomes "could not check". RED and AMBER stay. */
export function gate(result: MatchResult, meta: DatasetMeta | null | undefined, today = new Date()): MatchResult {
  return result.level === "GREY" && dataWarning(meta, today) ? { level: "UNREADABLE", reason: "no-data", records: [] } : result;
}

/** What the saved-medicines list may show for a stored check. */
export function shownCheck(last: { level: Level; reason: MatchReason } | undefined, meta: DatasetMeta | null | undefined, today = new Date()): { level: Level; reason: MatchReason } {
  if (!last || (last.level === "GREY" && dataWarning(meta, today))) return { level: "UNREADABLE", reason: "no-data" };
  return { level: last.level, reason: last.reason };
}
