import {
  ignorableWords,
  inTrailingRun,
  LEADING_ARTICLES,
  nameVariants,
  normalizeName,
  singulars,
} from "@/lib/name-tokens";

/**
 * Company search over names (#100). Every company name and every subsidiary
 * name goes through one scorer, a company ranks by its single best name (200
 * matching subsidiaries count no more than one), and exact ticker and PermID
 * hits are pinned first. Queries whose words are all one or two letters search
 * company names only.
 *
 * How a name matches: every query word must start a word of the name, and the
 * last one may be partly typed ("electr" matches "Electric"). No stemming and
 * no fuzzy matching, so a typo finds nothing. Punctuation can't hide a match,
 * "&" and "and" are interchangeable, and accents are ignored (tokenizing is in
 * `lib/name-tokens.ts`). A finished query word may also match by its singular
 * ("technologies" matches "Technology"), as a whole word only.
 *
 * Ranking, each rule only breaking ties the ones above it leave:
 *
 * 1. Match type: exact, then phrase (the query's words in a row), then all
 *    words in any order. Exact ignores only trailing legal forms ("Inc",
 *    "S.A. de C.V.") and a leading "The".
 * 2. The legal suffix the reader typed matches ("Rio Tinto Limited" beats
 *    "Rio Tinto plc").
 * 3. A word as typed beats a plural guess.
 * 4. A company's own name before a subsidiary's.
 * 5. Start of the name before the middle.
 * 6. A whole word before a partly typed one.
 * 7. Fewer leftover words (legal forms and connectives don't count).
 * 8. Fewer letters left in the partly typed word ("appl": Apple, Applix,
 *    AppLovin).
 * 9. Shorter name, standing in for prominence until there is a real signal.
 *
 * Why this order:
 *
 * - Rules 1-3 decide whether the name contains what the reader typed at all,
 *   so they come first for every kind of name.
 * - Rule 4 comes after them because readers don't know whether the entity
 *   they mean is filed as a company or a subsidiary: a better subsidiary match
 *   must beat a worse company match ("geico" exactly matches GEICO
 *   Corporation, so Berkshire Hathaway beats companies with "geico" further
 *   into the name). It comes before rules 5-8 because, on an equal match,
 *   subsidiary names outnumber company names 28 to 1, so any closeness rule
 *   above it would hand most ties to a subsidiary by volume alone. Moving it
 *   below the closeness rules was tried: "exx" then ranked HEICO's
 *   subsidiary Exxelia above Exxon Mobil.
 * - Rules 5-8 measure how much extra a name has. They never make a name right
 *   or wrong, so they only order equally good matches.
 *
 * The order is checked against a local benchmark of about 78,000 queries
 * (full names, typing prefixes, tickers, plurals, punctuation variants and
 * subsidiary names); change it only with that benchmark in hand, not to fix
 * one query.
 *
 * This file is pure: it never fetches. The browser loads company records and
 * subsidiary chunks and hands them to a `NameIndex`; the local benchmark
 * builds one over everything at once.
 */

/** One way a name matched a query. Lower is better in every field. */
type Match = {
  /** 0 exact, 1 phrase (the query's words in a row), 2 all words. */
  type: number;
  /** 0 when the legal suffix the query typed matches too ("Rio Tinto Limited"). */
  literal: number;
  /** 1 when a query word only matched by its singular form. */
  inflected: number;
  /** 1 when the match starts after the name's first word. */
  start: number;
  /** 1 when the last query word is only part of a name word. */
  partial: number;
  /** Words of the name the query didn't touch, legal suffixes and connectives aside. */
  left: number;
  /** Letters of the partly typed word not yet typed. */
  letters: number;
};

/** Rules compared between two names, in order. `sub` sits between inflected and start. */
const MATCH_KEYS = [
  "type",
  "literal",
  "inflected",
  "start",
  "partial",
  "left",
  "letters",
] as const;

type QueryVariant = {
  /** The query's words in this reading. */
  words: string[];
  /** Singular forms each word may also match by. */
  alt: string[][];
  /** Words to look candidates up by. See `LookupKey`. */
  keys: LookupKey[];
};

/**
 * One query word as a candidate lookup: connectives and trailing legal forms
 * are left out unless nothing else is left. Every name that matches the word
 * has a word starting with one of `forms` (as typed, then its singulars), and
 * so also with `prefix`, what the forms share ("technologies" and
 * "technology" share "technolog").
 */
export type LookupKey = {
  prefix: string;
  forms: string[];
};

function queryVariants(query: string): QueryVariant[] {
  return nameVariants(query, { query: true }).map(({ words }) => {
    const alt = words.map(singulars);
    const lookups = words.map((w, i) => ({
      prefix: alt[i].reduce(commonPrefix, w),
      forms: [w, ...alt[i]],
    }));
    const ignore = ignorableWords(lookups.map((l) => l.prefix));
    const keys = lookups.filter((_, k) => !ignore[k]);
    return { words, alt, keys: keys.length ? keys : lookups };
  });
}

function commonPrefix(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(0, i);
}

/** Which name word each query word matched, and how many of its letters. */
type Hits = [word: number, letters: number][];

/**
 * How query words `q` (with singulars `alt`) match name words `n`, or null if
 * they don't. With `hits`, also records which name words matched, for
 * highlighting.
 */
function scoreWords(
  q: readonly string[],
  alt: readonly string[][],
  n: readonly string[],
  hits?: Hits,
): Match | null {
  let inflected = 0;
  const eq = (i: number, x: string) => {
    if (x === q[i]) return true;
    if (alt[i].includes(x)) {
      inflected = 1;
      return true;
    }
    return false;
  };
  // A word the query may still be typing matches any name word it starts. A
  // singular is a guess at what a finished plural meant, so it matches whole
  // words only: "mars" must not read as "mar" and find Marriott.
  const pre = (i: number, x: string) => {
    if (x.startsWith(q[i])) return true;
    if (alt[i].includes(x)) {
      inflected = 1;
      return true;
    }
    return false;
  };
  // Letters of name word `x` that query word `i` accounts for: all of them
  // when it matched by a singular, which is always a whole word.
  const typedLength = (i: number, x: string) =>
    x.startsWith(q[i]) ? q[i].length : x.length;

  const ignore = ignorableWords(n);
  // Exact match: every word counts except a trailing run of legal forms and a
  // leading article.
  const exactIgnore = ignore.map(
    (v, k) =>
      v && (k === 0 ? LEADING_ARTICLES.has(n[k]) : inTrailingRun(n, k)),
  );
  const core: number[] = [];
  n.forEach((_, k) => {
    if (!exactIgnore[k]) core.push(k);
  });
  let first = 0;
  while (first < n.length - 1 && LEADING_ARTICLES.has(n[first])) first++;
  const leftOver = (hit: ReadonlySet<number>) =>
    n.filter((_, k) => !ignore[k] && !hit.has(k)).length;
  const li = q.length - 1;
  const tail = (w: string) => {
    const typed = typedLength(li, w);
    return { partial: w.length === typed ? 0 : 1, letters: w.length - typed };
  };

  const qIgnore = ignorableWords(q).map(
    (v, k) =>
      v && (k === 0 ? LEADING_ARTICLES.has(q[k]) : inTrailingRun(q, k)),
  );
  const qCore: number[] = [];
  q.forEach((_, i) => {
    if (!qIgnore[i]) qCore.push(i);
  });
  if (
    core.length &&
    core.length === qCore.length &&
    qCore.every((i, k) => eq(i, n[core[k]]))
  ) {
    const literal =
      n.length === q.length && q.every((_, i) => eq(i, n[i])) ? 0 : 1;
    if (hits) {
      for (const k of literal === 0 ? n.keys() : core) hits.push([k, n[k].length]);
    }
    return {
      type: 0,
      literal,
      inflected,
      start: 0,
      partial: 0,
      left: 0,
      letters: 0,
    };
  }

  for (let s = 0; s + q.length <= n.length; s++) {
    inflected = 0;
    if (!q.every((_, i) => (i < li ? eq(i, n[s + i]) : pre(i, n[s + i])))) {
      continue;
    }
    if (hits) {
      q.forEach((_, i) => hits.push([s + i, typedLength(i, n[s + i])]));
    }
    return {
      type: 1,
      literal: 0,
      inflected,
      start: s <= first ? 0 : 1,
      ...tail(n[s + li]),
      left: leftOver(new Set(q.map((_, i) => s + i))),
    };
  }

  // All words, any order: each query word takes a different name word it
  // starts. Taking the first free one can strand a later word ("america
  // american" against "American … of America") or settle for part of a word
  // when a whole one is free ("trust bank" against "Bankers Trust Savings
  // Bank"), so every assignment is tried and the best kept. Name words are
  // tried in order, so the first assignment found is the greedy one, and the
  // budget only bounds pathological queries.
  // Assigned inside `assign`, which TypeScript's narrowing can't follow.
  let best = null as Match | null;
  let bestUsed: number[] = [];
  let budget = ANY_ORDER_BUDGET;
  const used: number[] = [];
  const assign = (i: number, inflectedSoFar: number) => {
    if (budget <= 0) return;
    if (i === q.length) {
      budget--;
      const m: Match = {
        type: 2,
        literal: 0,
        inflected: inflectedSoFar,
        start: used[0] <= first ? 0 : 1,
        ...tail(n[used[li]]),
        left: leftOver(new Set(used)),
      };
      if (!best || compareMatch(m, best) < 0) {
        best = m;
        bestUsed = [...used];
      }
      return;
    }
    for (let k = 0; k < n.length; k++) {
      if (used.includes(k)) continue;
      inflected = 0;
      if (!pre(i, n[k])) continue;
      used.push(k);
      assign(i + 1, inflectedSoFar | inflected);
      used.pop();
    }
  };
  assign(0, 0);
  if (best && hits) {
    bestUsed.forEach((k, i) => hits.push([k, typedLength(i, n[k])]));
  }
  return best;
}

/** Most any-order assignments `scoreWords` tries for one name. */
const ANY_ORDER_BUDGET = 256;

function compareMatch(a: Match, b: Match): number {
  for (const k of MATCH_KEYS) if (a[k] !== b[k]) return a[k] - b[k];
  return 0;
}

/** The best way any reading of a name matches any reading of the query. */
function bestMatch(
  variants: readonly (readonly string[])[],
  query: readonly QueryVariant[],
): Match | null {
  let best: Match | null = null;
  for (const n of variants) {
    for (const { words, alt } of query) {
      const m = scoreWords(words, alt, n);
      if (m && (!best || compareMatch(m, best) < 0)) best = m;
    }
  }
  return best;
}

/** A company record as the search reads it. */
export type SearchCompany = {
  permId: string;
  name: string;
  tickers: readonly string[];
};

/** A subsidiary name and the indexes of the companies that disclose it. */
export type SearchSubsidiary = {
  name: string;
  owners: readonly number[];
};

/** One result row. */
export type NameHit = {
  /** Index into the companies the `NameIndex` was built with. */
  company: number;
  /** The name that matched: the company's own, or one of its subsidiaries. */
  name: string;
  /** True when `name` is a subsidiary's. */
  subsidiary: boolean;
  /**
   * Set when the row is pinned by an exact PermID or ticker match, with the
   * ticker as the company lists it, so a row can mark the one that matched.
   */
  pin?: Pin;
};

export type Pin = { kind: "permId" } | { kind: "ticker"; ticker: string };

type Entry = {
  company: number;
  subsidiary: boolean;
  text: string;
  variants: string[][];
};

type Row = Match & { sub: number; len: number; entry: Entry };

function compareRow(a: Row, b: Row): number {
  if (a.type !== b.type) return a.type - b.type;
  if (a.literal !== b.literal) return a.literal - b.literal;
  if (a.inflected !== b.inflected) return a.inflected - b.inflected;
  if (a.sub !== b.sub) return a.sub - b.sub;
  for (const k of MATCH_KEYS.slice(3)) if (a[k] !== b[k]) return a[k] - b[k];
  // The name text settles the rest, so which of a company's equally good names
  // it shows doesn't depend on the order its chunks loaded in.
  return (
    a.len - b.len ||
    a.entry.company - b.entry.company ||
    (a.entry.text < b.entry.text ? -1 : a.entry.text > b.entry.text ? 1 : 0)
  );
}

/** Words to names, with a sorted word list for prefix lookups. */
class Postings {
  private readonly byWord = new Map<string, number[]>();
  private sorted: string[] | null = null;

  add(words: Iterable<string>, id: number) {
    for (const w of words) {
      let list = this.byWord.get(w);
      if (!list) {
        list = [];
        this.byWord.set(w, list);
        this.sorted = null;
      }
      list.push(id);
    }
  }

  private range(prefix: string): [number, number] {
    this.sorted ??= [...this.byWord.keys()].sort();
    const words = this.sorted;
    let lo = 0;
    let hi = words.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (words[mid] < prefix) lo = mid + 1;
      else hi = mid;
    }
    let end = lo;
    while (end < words.length && words[end].startsWith(prefix)) end++;
    return [lo, end];
  }

  /** How many names have a word starting with `prefix`. */
  count(prefix: string): number {
    const [lo, hi] = this.range(prefix);
    let total = 0;
    for (let i = lo; i < hi; i++) total += this.byWord.get(this.sorted![i])!.length;
    return total;
  }

  /** Adds to `out` every name with a word starting with `prefix`. */
  collect(prefix: string, out: Set<number>) {
    const [lo, hi] = this.range(prefix);
    for (let i = lo; i < hi; i++) {
      for (const id of this.byWord.get(this.sorted![i])!) out.add(id);
    }
  }
}

const rarest = (postings: Postings) => (keys: readonly LookupKey[]) =>
  keys.reduce((a, b) =>
    postings.count(b.prefix) < postings.count(a.prefix) ? b : a,
  ).prefix;

/** The lookup prefixes of a query, for a caller that loads subsidiaries on demand. */
export type QueryLookups = {
  /** True when every word is 1-2 letters: only company names are searched. */
  companyOnly: boolean;
  /** For each reading of the query, the words candidates may be looked up by. */
  keys: LookupKey[][];
};

export function queryLookups(query: string): QueryLookups {
  const variants = queryVariants(query);
  return { companyOnly: isCompanyOnly(variants), keys: variants.map((v) => v.keys) };
}

function isCompanyOnly(variants: readonly QueryVariant[]): boolean {
  let longest = 0;
  for (const v of variants) for (const w of v.words) longest = Math.max(longest, w.length);
  return longest < 3;
}

const normalizeTicker = (t: string) => t.trim().toUpperCase().replace(/\s+/g, " ");

export type SearchOptions = {
  /** False to search company names, tickers and PermIDs only. */
  subsidiaries?: boolean;
  /**
   * Picks, for one reading of the query, the prefixes to look subsidiaries up
   * by, or null to skip subsidiaries for that reading. One key's `prefix`, or
   * all of one key's `forms`, finds every subsidiary that can match, provided
   * every subsidiary with a word starting with them has been added. Fewer
   * forms find fewer: the typed form alone misses names that only match by a
   * singular. The default picks the `prefix` with the fewest names added.
   */
  subsidiaryKey?: (keys: readonly LookupKey[]) => readonly string[] | null;
};

/**
 * The searchable names: every company's own name, ticker and PermID, plus
 * whichever subsidiary names have been added.
 */
export class NameIndex {
  private readonly entries: Entry[] = [];
  private readonly companyWords = new Postings();
  private readonly subsidiaryWords = new Postings();
  /** Normalized ticker to the companies listing it, with the ticker as listed. */
  private readonly tickers = new Map<string, { company: number; ticker: string }[]>();
  private readonly permIds = new Map<string, number>();
  private readonly addedSubsidiaries = new Set<string>();

  constructor(readonly companies: readonly SearchCompany[]) {
    companies.forEach((company, c) => {
      this.permIds.set(company.permId, c);
      for (const t of company.tickers) {
        const key = normalizeTicker(t);
        const list = this.tickers.get(key) ?? [];
        if (!list.some((l) => l.company === c)) list.push({ company: c, ticker: t });
        this.tickers.set(key, list);
      }
      this.addEntry(this.companyWords, {
        company: c,
        subsidiary: false,
        text: company.name,
        variants: nameVariants(company.name).map((v) => v.words),
      });
    });
  }

  private addEntry(postings: Postings, entry: Entry) {
    const id = this.entries.push(entry) - 1;
    postings.add(new Set(entry.variants.flat()), id);
  }

  /** Adds subsidiary names. A name already added is skipped. */
  addSubsidiaries(subsidiaries: Iterable<SearchSubsidiary>) {
    for (const { name, owners } of subsidiaries) {
      if (this.addedSubsidiaries.has(name)) continue;
      this.addedSubsidiaries.add(name);
      const variants = nameVariants(name).map((v) => v.words);
      for (const company of owners) {
        this.addEntry(this.subsidiaryWords, {
          company,
          subsidiary: true,
          text: name,
          variants,
        });
      }
    }
  }

  /** Every company matching `query`, best first. */
  search(query: string, options: SearchOptions = {}): NameHit[] {
    const raw = query.trim();
    const pinned: { company: number; pin: Pin }[] = [];
    const permId = this.permIds.get(raw);
    if (permId !== undefined) {
      pinned.push({ company: permId, pin: { kind: "permId" } });
    }
    for (const { company, ticker } of this.tickers.get(normalizeTicker(raw)) ?? []) {
      if (company !== permId) pinned.push({ company, pin: { kind: "ticker", ticker } });
    }

    const variants = queryVariants(query);
    const pool = new Set<number>();
    const companyKey = rarest(this.companyWords);
    const subsidiaryKey =
      options.subsidiaryKey ??
      ((keys: readonly LookupKey[]) => [rarest(this.subsidiaryWords)(keys)]);
    const withSubsidiaries =
      options.subsidiaries !== false && !isCompanyOnly(variants);
    for (const { keys } of variants) {
      this.companyWords.collect(companyKey(keys), pool);
      if (!withSubsidiaries) continue;
      for (const prefix of subsidiaryKey(keys) ?? []) {
        this.subsidiaryWords.collect(prefix, pool);
      }
    }

    const best = new Map<number, Row>();
    for (const id of pool) {
      const entry = this.entries[id];
      const m = bestMatch(entry.variants, variants);
      if (!m) continue;
      const row: Row = {
        ...m,
        sub: entry.subsidiary ? 1 : 0,
        len: entry.text.length,
        entry,
      };
      const prev = best.get(entry.company);
      if (!prev || compareRow(row, prev) < 0) best.set(entry.company, row);
    }

    const rows = [...best.values()].sort(compareRow);
    const hits: NameHit[] = pinned.map(({ company, pin }) => {
      const row = best.get(company);
      return row
        ? { company, name: row.entry.text, subsidiary: row.entry.subsidiary, pin }
        : { company, name: this.companies[company].name, subsidiary: false, pin };
    });
    const pinnedSet = new Set(pinned.map((p) => p.company));
    for (const row of rows) {
      if (pinnedSet.has(row.entry.company)) continue;
      hits.push({
        company: row.entry.company,
        name: row.entry.text,
        subsidiary: row.entry.subsidiary,
      });
    }
    return hits;
  }
}

/**
 * One run of a name, flagged by whether the query matched it. Data rather than
 * markup, so `components/` and `domains/` can each render it their own way
 * without sharing a component across layers.
 */
export type MatchSegment = {
  text: string;
  matched: boolean;
};

/** A subsidiary name a company matched through, with its matched runs. */
export type SubsidiaryMatch = {
  /** The name exactly as disclosed, accents and punctuation intact. */
  name: string;
  /** `name` split into runs; concatenating every `text` gives `name` back. */
  segments: MatchSegment[];
};

/** A name tokenized once, for matching against with `nameMatcher`. */
export type NameReadings = readonly (readonly string[])[];

export function nameReadings(name: string): NameReadings {
  return nameVariants(name).map((v) => v.words);
}

/**
 * `nameMatches` for one query over many names, such as a filter over a long
 * list: the query is read once, and a name with no word starting each of the
 * query's lookup words is passed over without being scored. No such name can
 * match, since every lookup word must start a word of a matching name.
 */
export function nameMatcher(query: string): (name: NameReadings) => boolean {
  const variants = queryVariants(query);
  if (variants.length === 0) return () => false;
  const prefixes = variants.map((v) => v.keys.map((k) => k.prefix));
  return (name) =>
    name.some((words) =>
      prefixes.some((ps) => ps.every((p) => words.some((w) => w.startsWith(p)))),
    ) && bestMatch(name, variants) !== null;
}

/** True when `name` matches `query` under the search's rules. */
export function nameMatches(query: string, name: string): boolean {
  return nameMatcher(query)(nameReadings(name));
}

/**
 * `name` split into runs, with the words that make it match `query` marked,
 * using the same reading of the name the ranking chose. Concatenating every
 * `text` gives `name` back. A name that doesn't match comes back as one
 * unmatched run.
 */
export function highlightName(query: string, name: string): MatchSegment[] {
  const plain = [{ text: name, matched: false }];
  const normalized = normalizeName(name);
  // Offsets are found on the normalized name and applied to the original,
  // which is only sound while normalizing keeps the length.
  if (normalized.length !== name.length) return plain;
  const variants = queryVariants(query);
  let best: { m: Match; hits: Hits; spans: [number, number][] } | null = null;
  for (const v of nameVariants(name, { spans: true })) {
    for (const { words, alt } of variants) {
      const hits: Hits = [];
      const m = scoreWords(words, alt, v.words, hits);
      if (m && (!best || compareMatch(m, best.m) < 0)) {
        best = { m, hits, spans: v.spans! };
      }
    }
  }
  if (!best) return plain;
  const { hits, spans } = best;

  const ranges: [number, number][] = hits.map(([k, letters]) => {
    const [start, end] = spans[k];
    // Walk `letters` letters and digits into the word, skipping punctuation in
    // a joined word ("coca-cola" read as "cocacola").
    let pos = start;
    let counted = 0;
    while (pos < end && counted < letters) {
      if (/[\p{L}\p{N}]/u.test(normalized[pos])) counted++;
      pos++;
    }
    return [start, pos];
  });
  ranges.sort((a, b) => a[0] - b[0]);
  const segments: MatchSegment[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (end <= cursor) continue;
    const from = Math.max(start, cursor);
    const last = segments[segments.length - 1];
    if (from > cursor) {
      segments.push({ text: name.slice(cursor, from), matched: false });
      segments.push({ text: name.slice(from, end), matched: true });
    } else if (last?.matched) {
      last.text += name.slice(from, end);
    } else {
      segments.push({ text: name.slice(from, end), matched: true });
    }
    cursor = end;
  }
  if (cursor < name.length) segments.push({ text: name.slice(cursor), matched: false });
  return segments;
}
