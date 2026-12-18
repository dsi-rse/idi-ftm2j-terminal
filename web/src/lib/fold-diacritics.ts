/**
 * Strips diacritics from a string, leaving the base letters — `"Panamá"` →
 * `"Panama"`, `"Farmacéutica"` → `"Farmaceutica"`.
 *
 * Search folds both the names and the query through this function (see
 * `normalizeName` in `name-tokens.ts`), which is the only reason a reader who
 * types ASCII finds the names that carry an accent. Both sides matter —
 * folding one and not the other breaks search rather than improving it.
 *
 * Only nonspacing marks are removed. Letters that NFD does not decompose —
 * `ß`, `ł`, `ı`, `Þ` — survive untouched, so the 18 names in the dataset that
 * use them are still only reachable by typing them. Transliterating those is a
 * different and much larger problem than dropping accents.
 *
 * The fold is one code point in, one code point out for every value this site
 * indexes: all 82,682 of them are already NFC, and none changes length when
 * folded. `highlightName` in `name-search.ts` maps offsets computed on the
 * folded string back onto the original and relies on that, falling back to an
 * unhighlighted name when the lengths differ.
 */
export function foldDiacritics(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .normalize("NFC");
}
