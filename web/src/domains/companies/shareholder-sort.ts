import type { CurrentShareholder } from "@/types/domain";

/**
 * How the Shareholders table searches and orders holdings.
 *
 * Pure and free of React: the table, the page's preview and the build script
 * that writes each holdings file all order holdings through
 * {@link sortShareholders}, so the preview is always the first rows of the full
 * list and nothing jumps when the list loads.
 */

/** Every column that can be sorted; the `#` position column cannot. */
export type SortKey =
  | "holder"
  | "country"
  | "security"
  | "reported"
  | "shares"
  | "value";
export type SortState = { key: SortKey; direction: "asc" | "desc" };

/** Keys whose values are numbers; the rest sort as text. */
export const NUMERIC_KEYS: ReadonlySet<SortKey> = new Set(["shares", "value"]);

/**
 * Largest USD market value first. There is no percent-ownership column to sort
 * on — the shareholder-tracker reports no shares-outstanding denominator — so
 * value is the natural default order, but every other column is sortable too.
 */
export const DEFAULT_SORT: SortState = { key: "value", direction: "desc" };

export function filterShareholders(
  holdings: CurrentShareholder[],
  query: string,
): CurrentShareholder[] {
  const q = query.trim().toLowerCase();
  if (!q) return holdings;
  return holdings.filter(
    (holding) =>
      (holding.investor.name ?? "").toLowerCase().includes(q) ||
      holding.investorType.toLowerCase().includes(q) ||
      (holding.investorCountry ?? "").toLowerCase().includes(q),
  );
}

/**
 * The sortable value for one column, normalizing "missing" to null: a blank
 * `securityType` ("") and an absent date/name are all treated as no value so
 * they can be forced last.
 */
function sortValue(
  holding: CurrentShareholder,
  key: SortKey,
): string | number | null {
  switch (key) {
    case "holder":
      return holding.investor.name;
    case "country":
      return holding.investorCountry;
    case "security":
      return holding.securityType || null;
    case "reported":
      return holding.asOf || null;
    case "shares":
      return holding.sharesOwned;
    case "value":
      return holding.marketValueUsd;
  }
}

/**
 * Sorts by the active column, keeping holdings with no value for that column
 * last in **both** directions. An absent value is missing information, not a
 * zero or an empty string, so neither direction should open with blank cells.
 * Numeric columns compare as numbers; the rest compare as localized text. Ties
 * keep their original order (`Array.prototype.sort` is stable).
 */
export function sortShareholders(
  holdings: CurrentShareholder[],
  sort: SortState,
): CurrentShareholder[] {
  const factor = sort.direction === "desc" ? -1 : 1;
  const numeric = NUMERIC_KEYS.has(sort.key);
  return [...holdings].sort((a, b) => {
    const av = sortValue(a, sort.key);
    const bv = sortValue(b, sort.key);
    if (av === null || bv === null) {
      if (av === bv) return 0;
      return av === null ? 1 : -1;
    }
    if (numeric) return ((av as number) - (bv as number)) * factor;
    return String(av).localeCompare(String(bv)) * factor;
  });
}

/** Holdings in the table's default order: largest market value first. */
export function sortByValue(
  holdings: CurrentShareholder[],
): CurrentShareholder[] {
  return sortShareholders(holdings, DEFAULT_SORT);
}
