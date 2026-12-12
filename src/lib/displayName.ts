// Display-only repair of medicine names. The CDSCO lists wrap long words across
// lines, so some records read "Pantoprazol e tablets IP" or "RABEPRAZOL E".
// The record itself (r.name) is never changed: matching, IDs, batch numbers
// and the official evidence use the original text. Only what is shown on screen
// is joined back, and only for a fixed list of known medicine words.

/** Whole words that CDSCO line-wrapping splits in the current dataset. */
const KNOWN = new Set([
  "PANTOPRAZOLE", "RABEPRAZOLE", "PARACETAMOL", "PHENYLEPHRINE", "ONDANSETRON", "DISINTEGRATING",
  "METHYLCOBALAMIN", "MECOBALAMIN", "FEXOFENADINE", "DEXAMETHASONE", "CEFPODOXIME", "BETAMETHASONE",
  "BETAHISTINE", "SERRATIOPEPTIDASE", "CHLORZOXAZONE", "HYDROCHLORIDE", "DIHYDROCHLORIDE",
  "HYDROXYCHLOROQUINE", "HYDROBROMIDE", "CHLORPHENIRAMINE", "DEXTROMETHORPHAN", "CYPROHEPTADINE",
  "DIPHENHYDRAMINE",
]);

/** "Pantoprazol e tablets IP" -> "Pantoprazole tablets IP". Unknown text is returned unchanged. */
export function displayName(raw: string | null | undefined): string {
  const parts = String(raw ?? "").split(" ");
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const a = parts[i], b = parts[i + 1];
    if (b !== undefined) {
      const la = a.match(/([A-Za-z]+)$/)?.[1] ?? "";
      const lb = b.match(/^([A-Za-z]+)/)?.[1] ?? "";
      if (la && lb && !KNOWN.has(la.toUpperCase()) && KNOWN.has((la + lb).toUpperCase())) {
        out.push(a + b);
        i++;
        continue;
      }
    }
    out.push(a);
  }
  return out.join(" ");
}
