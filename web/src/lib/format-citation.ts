import { BUILD_DATE } from "@/lib/format-build-date";

type CitationParts = {
  /** The page being cited, e.g. a company name. Omitted for the whole site. */
  title?: string;
  /** The page's address. Omitted until there is one worth printing. */
  url?: string;
};

/**
 * Closes a title with a period unless it already ends in one, so a name like
 * "Apple Inc." cites as “Apple Inc.” rather than “Apple Inc..”.
 */
function endWithPeriod(text: string): string {
  return /[.?!]$/.test(text) ? text : `${text}.`;
}

/**
 * The suggested citation for FTM2J or one of its pages. The About page cites the
 * site; a company page's Cite button adds the company and the page address. One
 * builder so the two cannot drift apart.
 *
 * "Data as of" is the build date, not the reader's access date: the site is
 * static, so the build is when the data on the page was last refreshed. Without
 * a build date the clause is dropped rather than print a placeholder.
 */
export function formatCitation({ title, url }: CitationParts = {}): string {
  return [
    "Inclusive Development International.",
    title ? `“${endWithPeriod(title.trim())}”` : null,
    "FTM2J Terminal.",
    BUILD_DATE ? `Data as of ${BUILD_DATE}.` : null,
    url ? `${url}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}
