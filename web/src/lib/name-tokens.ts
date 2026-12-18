import { foldDiacritics } from "@/lib/fold-diacritics";

/**
 * How company and subsidiary names, and search queries, are cut into words for
 * the name index (#100). The build script that writes the index and the browser
 * that searches it both read names through this file, so the words a chunk is
 * filed under are always the words a query looks up.
 *
 * How a tokenized name matches a query is in `lib/name-search.ts`; the rule
 * here is that punctuation can never hide a match. "Coca-Cola" is the words
 * coca + cola *and* the word cocacola, "H & R Block" is h + r + block *and*
 * hr + block, and "&" and "and" are interchangeable because "and" is dropped.
 */

/**
 * Legal forms. Ignored only as a trailing run ("Rio Tinto plc",
 * "... S.A. de C.V."), so "NV Energy" keeps "nv" as a real word.
 */
export const LEGAL_FORMS: ReadonlySet<string> = new Set(
  "inc incorporated corp corporation co company cos ltd limited llc lp llp plc sa sab s a cv rl r l ag se nv bv gmbh kg spa srl sas ab as oy pty pte bhd sdn".split(
    " ",
  ),
);

/** Connectives. Never count as a word of a name, wherever they appear. */
export const CONNECTIVES: ReadonlySet<string> = new Set(
  "the of and et du de des del la le les el d l y".split(" "),
);

/** Articles skipped at the start of a name: "The Coca-Cola Co", "L'Oréal". */
export const LEADING_ARTICLES: ReadonlySet<string> = new Set(
  "the l la le les el los las il d".split(" "),
);

/**
 * One way of reading a name as words. `spans[k]` is where word `k` sits in the
 * original string, as `[start, end)`; present only when asked for, because the
 * index reads hundreds of thousands of names and only highlighting needs it.
 */
export type NameVariant = {
  words: string[];
  spans?: [number, number][];
};

/**
 * Search-normalized form: accents folded, then lowercased. That order matters:
 * "İ" lowercases to two code points, but folding first strips the dot, so the
 * result stays one code point per input code point and offsets stay valid.
 */
export function normalizeName(value: string): string {
  return foldDiacritics(value).toLowerCase();
}

const WORD = /[\p{L}\p{N}]+/gu;
const isSingleLetter = (w: string) => w.length === 1 && /\p{L}/u.test(w);

type Token = { w: string; start: number; end: number };

/**
 * The readings of `text` as word lists, deduplicated:
 *
 * - split on everything but letters and digits ("coca-cola" gives coca, cola);
 * - each whitespace-separated run with its punctuation removed ("cocacola");
 * - runs of single letters merged ("h & r block" gives hr, block);
 * - for a query of several words, all of them run together ("coca cola" also
 *   tries "cocacola", which finds a name written "CocaCola").
 *
 * "and" is dropped from every reading, so "procter and gamble" and
 * "Procter & Gamble" read the same.
 */
export function nameVariants(
  text: string,
  options: { query?: boolean; spans?: boolean } = {},
): NameVariant[] {
  const f = normalizeName(text);
  const split: Token[] = [];
  for (const m of f.matchAll(WORD)) {
    if (m[0] !== "and") {
      split.push({ w: m[0], start: m.index, end: m.index + m[0].length });
    }
  }
  const joined: Token[] = [];
  for (const m of f.matchAll(/\S+/gu)) {
    const w = m[0].replace(/[^\p{L}\p{N}]/gu, "");
    if (w && w !== "and") {
      joined.push({ w, start: m.index, end: m.index + m[0].length });
    }
  }
  const letters: (Token & { single: boolean })[] = [];
  for (const t of split) {
    const last = letters.at(-1);
    if (isSingleLetter(t.w) && last?.single) {
      last.w += t.w;
      last.end = t.end;
    } else {
      letters.push({ ...t, single: isSingleLetter(t.w) });
    }
  }
  const readings: Token[][] = [split, joined, letters];
  if (options.query && split.length > 1) {
    readings.push([
      {
        w: split.map((t) => t.w).join(""),
        start: split[0].start,
        end: split[split.length - 1].end,
      },
    ]);
  }
  const seen = new Set<string>();
  const out: NameVariant[] = [];
  for (const tokens of readings) {
    if (tokens.length === 0) continue;
    const words = tokens.map((t) => t.w);
    const key = words.join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      options.spans
        ? { words, spans: tokens.map((t) => [t.start, t.end]) }
        : { words },
    );
  }
  return out;
}

/**
 * Singular forms a query word may also match by: "technologies" gives
 * technology and technologie (for "Compagnie", "Engie"), "holdings" gives
 * holding. "ss" words ("business") are left alone.
 */
export function singulars(w: string): string[] {
  if (w.length > 4 && w.endsWith("ies")) {
    return [`${w.slice(0, -3)}y`, w.slice(0, -1)];
  }
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) {
    return [w.slice(0, -1)];
  }
  return [];
}

/** True if word `k` sits in the trailing run of legal forms and connectives. */
export function inTrailingRun(words: readonly string[], k: number): boolean {
  for (let j = k; j < words.length; j++) {
    if (!LEGAL_FORMS.has(words[j]) && !CONNECTIVES.has(words[j])) return false;
  }
  return k > 0;
}

/**
 * For each word, whether it does *not* count as a word of the name: every
 * connective, plus the trailing run of legal forms. The first word always
 * counts, so a name that is nothing but a legal form still has one word.
 */
export function ignorableWords(words: readonly string[]): boolean[] {
  const out = words.map((w) => CONNECTIVES.has(w));
  for (
    let k = words.length - 1;
    k > 0 && (LEGAL_FORMS.has(words[k]) || CONNECTIVES.has(words[k]));
    k--
  ) {
    out[k] = true;
  }
  return out;
}

/**
 * Whether the subsidiary index files a name under `word`: any word of two or
 * more letters, legal forms and connectives included. Leaving those out would
 * shrink the index but lose names: "spa" would miss "Spa Resort" and "del"
 * would miss "Del Monte". Filing everything means any lookup prefix of two or
 * more letters finds every name it can match. Very common words like "llc"
 * land in large chunks that the browser declines to load (see
 * `MAX_LOOKUP_SIZE` in `lib/search-index-files.ts`).
 */
export function isIndexedWord(word: string): boolean {
  return word.length >= 2;
}

/** Every distinct word the subsidiary index files `name` under. */
export function indexedWords(name: string): string[] {
  const out = new Set<string>();
  for (const v of nameVariants(name)) {
    for (const w of v.words) if (isIndexedWord(w)) out.add(w);
  }
  return [...out];
}
