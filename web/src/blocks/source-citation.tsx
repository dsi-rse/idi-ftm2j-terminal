import { cn } from "@/lib/utils";
import type { Source } from "@/types/domain";

/**
 * Names up to this many characters stay on one line. The longest form name,
 * "SEC 10-K/A Exhibit 21", is 21; at the data size that is about 150px, which
 * fits the narrowest source line (a 320px screen).
 */
const UNBROKEN_NAME_MAX = 24;

/**
 * A source name kept from splitting mid-name. Browsers break after a hyphen
 * and at spaces, which turns "SEC 20-F" into "SEC 20-" / "F" or "SEC" /
 * "20-F". A short name is held on one line whole. A longer one, such as
 * "U.S. SECURITIES AND EXCHANGE COMMISSION (SEC)", still wraps at its spaces
 * so it fits a narrow footer; only its hyphenated words are held together.
 */
function unbrokenFormNames(name: string) {
  if (name.length <= UNBROKEN_NAME_MAX) {
    return <span className={cn("whitespace-nowrap")}>{name}</span>;
  }
  return name.split(/(\s+)/).map((word, i) =>
    word.includes("-") ? (
      <span key={i} className={cn("whitespace-nowrap")}>
        {word}
      </span>
    ) : (
      word
    ),
  );
}

type SourceCitationProps = {
  source: Source;
  /**
   * How this source was dated, in the wording that fits the fact being cited —
   * e.g. `"filed on 2017-02-13, retrieved 2026-08-03"` for a filing, or
   * `"last accessed 2026-08-01"` for a record that reports no filing date.
   *
   * Name the kind of date. A filing's date is the day it reached EDGAR, not the
   * fiscal period it covers — the two differ by a median of 58 days, and 113 of
   * the 134 companies with subsidiary lists filed them in a different year than
   * the one they report on. A bare date invites the reader to assume the wrong
   * one.
   */
  detail?: string;
};

/**
 * A citation for one {@link Source}, rendered as the source's name linked to the
 * document it came from.
 *
 * The URL is deliberately not printed as text. SEC Archives URLs run past a
 * hundred characters and wrap across several lines of a source footer, which
 * buries the name that actually tells a reader what the citation is. The
 * destination stays reachable through the link and its `title`.
 */
export function SourceCitation({ source, detail }: SourceCitationProps) {
  return (
    <>
      <a
        href={source.url}
        title={source.url}
        className={cn("underline hover:text-foreground")}
        target="_blank"
        rel="noreferrer"
      >
        {unbrokenFormNames(source.name)}
      </a>
      {detail ? ` (${detail})` : null}.
    </>
  );
}
