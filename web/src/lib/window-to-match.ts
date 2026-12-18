import type { MatchSegment } from "@/lib/name-search";

/**
 * How many characters of context to keep before the first hit. A subsidiary
 * name shows on one truncated line, so this is roughly "how far into the name
 * the match may sit before the front is elided" — small, because the row is
 * narrow and the point is to get the highlight on screen, not to preserve the
 * lead-in.
 */
const LEAD_BUDGET = 16;

/**
 * Repositions a segmented name so its first hit is visible on a single
 * truncated line.
 *
 * The match can sit deep in a long name — `Participacoes` in "1-800-Flowers.com
 * DO Brasil Participacoes LTD" — where CSS truncation drops it off the right
 * edge and the row reads as though it matched nothing. This trims whole words
 * off the *front* until the first hit is within `LEAD_BUDGET`, and reports a
 * `leadingEllipsis` the caller renders as "…". The tail still truncates with
 * CSS; whole words are kept (not a mid-word slice) so the surviving context
 * still reads.
 *
 * Callers keep the full, untrimmed name available to assistive tech (an sr-only
 * copy) — this only moves what a sighted reader sees into view, it does not
 * discard information. A name with no hit, or a hit already near the start,
 * comes back untouched and unflagged.
 */
export function windowToMatch(segments: MatchSegment[]): {
  segments: MatchSegment[];
  leadingEllipsis: boolean;
} {
  const first = segments.findIndex((s) => s.matched);
  if (first <= 0) return { segments, leadingEllipsis: false };

  const leading = segments
    .slice(0, first)
    .map((s) => s.text)
    .join("");
  if (leading.length <= LEAD_BUDGET) return { segments, leadingEllipsis: false };

  // Keep trailing whole words of the lead-in up to the budget. Splitting on the
  // separator (kept) means a word and the space after it stay together, so the
  // trimmed context does not begin mid-word.
  const parts = leading.split(/(\s+)/);
  let kept = "";
  for (let i = parts.length - 1; i >= 0; i--) {
    if (kept && kept.length + parts[i].length > LEAD_BUDGET) break;
    kept = parts[i] + kept;
  }
  return {
    segments: [
      { text: kept.replace(/^\s+/, ""), matched: false },
      ...segments.slice(first),
    ],
    leadingEllipsis: true,
  };
}
