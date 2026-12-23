import {
  highlightName,
  type MatchSegment,
  nameMatches,
} from "@/lib/name-search";
import { nameVariants } from "@/lib/name-tokens";

import type { CompanySearchResultItem } from "./hooks/use-all-companies-search";
import type { CompanySearchMeta } from "./stores/companies";

/** True when search reads anything in `text` ("and" or "&" alone it doesn't). */
const searchable = (text: string) =>
  nameVariants(text, { query: true }).length > 0;

/**
 * The Recent and Saved tabs' search: the companies kept on this device that
 * match the rail's query, each segmented for the same highlight an All result
 * gets.
 *
 * It searches the fields a stored entry keeps -- name, tickers and PermID;
 * sector and country are display-only, as on the All tab (#100). A company
 * matches when the whole query matches one field under the All tab's rules
 * (`nameMatches`), so "jp morgan" finds JPMorgan Chase here as it does there.
 * The one addition is a query that spans fields, "apple aapl": every word
 * matches some field, and no one field takes them all. Subsidiaries are not
 * searched: the store deliberately drops them (see `toSearchMeta`), which is
 * why these tabs' placeholder does not offer them.
 *
 * An empty query returns the list unchanged, unsegmented, so the rows render
 * plain. A query search can't read ("&") matches nothing, as on All.
 */
export function filterStoredCompanies<T extends CompanySearchMeta>(
  companies: T[],
  query: string,
): (T & CompanySearchResultItem)[] {
  if (query.trim() === "") return companies;
  if (!searchable(query)) return [];
  const words = query.split(/\s+/).filter(searchable);

  return companies.flatMap((company) => {
    const tickers = company.tickers ?? [];
    const fields = [company.companyName, company.permId, ...tickers];
    // What to highlight each field against: the whole query when it matched,
    // otherwise the words it took in a query that spans fields.
    let highlightFor: (field: string) => string;
    if (fields.some((field) => nameMatches(query, field))) {
      highlightFor = () => query;
    } else if (
      words.length > 1 &&
      words.every((word) => fields.some((field) => nameMatches(word, field))) &&
      !fields.some((field) => words.every((word) => nameMatches(word, field)))
    ) {
      highlightFor = (field) =>
        words.filter((word) => nameMatches(word, field)).join(" ");
    } else {
      return [];
    }
    const segments = (field: string): MatchSegment[] =>
      highlightName(highlightFor(field), field);
    return [
      {
        ...company,
        nameSegments: segments(company.companyName),
        permIdSegments: segments(company.permId),
        tickerSegments: tickers.map(segments),
      },
    ];
  });
}
