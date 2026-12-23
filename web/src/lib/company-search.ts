import { isIndexedWord } from "@/lib/name-tokens";
import {
  highlightName,
  type LookupKey,
  type MatchSegment,
  NameIndex,
  type NameHit,
  queryLookups,
  type SubsidiaryMatch,
} from "@/lib/name-search";
import {
  type ChunkRow,
  type CompaniesFile,
  type CurrentFile,
  MAX_LOOKUP_SIZE,
  type ManifestEntry,
  SEARCH_DIR,
  searchFiles,
} from "@/lib/search-index-files";

/**
 * Company search in the browser (#100), over the static files
 * `scripts/write-search-index.ts` writes (see `lib/search-index-files.ts`).
 *
 * Company names, tickers and PermIDs are always searched in full: they arrive
 * in one file. Subsidiary names arrive in chunks, each covering a range of the
 * sorted words they're filed under. For each query, the search picks one word
 * to look subsidiaries up by, loads every chunk that word's prefix overlaps,
 * and so has every subsidiary that could match. A word so common that its
 * chunks add up to more than `MAX_LOOKUP_SIZE` ("hol", "llc") skips subsidiaries
 * instead, and the query searches company names only.
 */

/** A company as search results and the browse page show it. */
export type CompanyRecord = {
  permId: string;
  name: string;
  tickers: string[];
  country: string | null;
  /** Most specific first. */
  sectors: string[];
};

/** One result row. */
export type CompanyHit = Omit<NameHit, "company"> & { company: CompanyRecord };

/** What a result row marks, as data each surface renders its own way. */
export type HitHighlights = {
  /** The company name, marked only when it is the name that matched. */
  name: MatchSegment[];
  /** The subsidiary the company matched through, if that's how it matched. */
  subsidiary: SubsidiaryMatch | null;
  /** Per company ticker, in order: true for the one an exact query matched. */
  tickers: boolean[];
  /** True when the query was the company's PermID. */
  permId: boolean;
};

/**
 * How a hit reads, highlighted against `query`, the query it was found for.
 * The popup and the rail both render from this, so they mark the same things.
 */
export function hitHighlights(hit: CompanyHit, query: string): HitHighlights {
  const { company, pin } = hit;
  return {
    name: hit.subsidiary
      ? [{ text: company.name, matched: false }]
      : highlightName(query, company.name),
    subsidiary: hit.subsidiary
      ? { name: hit.name, segments: highlightName(query, hit.name) }
      : null,
    tickers: company.tickers.map(
      (t) => pin?.kind === "ticker" && pin.ticker === t,
    ),
    permId: pin?.kind === "permId",
  };
}

const url = (file: string) => `/${SEARCH_DIR}/${file}`;

type Loaded = {
  version: string;
  companies: CompanyRecord[];
  manifest: ManifestEntry[];
  index: NameIndex;
  chunks: Map<number, Promise<void>>;
};

/** A file under the current version has gone: a new deploy replaced it. */
class StaleVersionError extends Error {}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (response.status === 404) throw new StaleVersionError(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

let loading: Promise<Loaded> | null = null;

function load(): Promise<Loaded> {
  if (loading) return loading;
  const promise = (async () => {
    // The pointer is revalidated; everything it points at never changes.
    const { version } = await fetchJson<CurrentFile>(
      url(searchFiles.current),
      { cache: "no-cache" },
    );
    const [file, manifest] = await Promise.all([
      fetchJson<CompaniesFile>(url(searchFiles.companies(version))),
      fetchJson<ManifestEntry[]>(url(searchFiles.manifest(version))),
    ]);
    const companies = file.companies.map(
      ([permId, name, tickers, country, sectors]): CompanyRecord => ({
        permId,
        name,
        tickers,
        country: country >= 0 ? file.countries[country] : null,
        sectors: sectors.map((s) => file.sectors[s]),
      }),
    );
    return {
      version,
      companies,
      manifest,
      index: new NameIndex(companies),
      chunks: new Map(),
    };
  })();
  loading = promise;
  // A failed load is forgotten, so the next search tries again.
  promise.catch(() => {
    if (loading === promise) loading = null;
  });
  return promise;
}

/** Chunks whose word range overlaps the words starting with `prefix`. */
function chunksFor(manifest: ManifestEntry[], prefix: string): number[] {
  const end = `${prefix}\uffff`;
  const out: number[] = [];
  manifest.forEach(([first, last], i) => {
    if (last >= prefix && first <= end) out.push(i);
  });
  return out;
}

type Plan = {
  /** For each reading of the query (by `readingId`), the subsidiary lookup prefixes, or null. */
  picks: Map<string, string[] | null>;
  /** Chunks the picks need. */
  chunks: number[];
};

const readingId = (keys: readonly LookupKey[]) =>
  keys.map((k) => k.forms.join("\u0001")).join("\u0000");

/**
 * Picks, for each reading of the query, what to look subsidiaries up by: one
 * query word's forms (as typed and its singulars), whose chunks add up to at
 * most `MAX_LOOKUP_SIZE`. A word whose every form fits is preferred, since it finds
 * every subsidiary that can match. Failing that, a word's typed form alone,
 * which misses only names that match by a singular: "manas" still searches
 * subsidiaries though its singular "mana" runs into "management". Among
 * those, the smallest size not yet loaded wins, then the smallest size.
 */
function plan(loaded: Loaded, query: string): Plan {
  const picks = new Map<string, string[] | null>();
  const chunks = new Set<number>();
  const lookups = queryLookups(query);
  if (lookups.companyOnly) return { picks, chunks: [] };
  for (const keys of lookups.keys) {
    let best: {
      forms: string[];
      spans: number[];
      complete: boolean;
      missing: number;
      bytes: number;
    } | null = null;
    for (const key of keys) {
      for (const forms of [key.forms, key.forms.slice(0, 1)]) {
        if (!forms.every(isIndexedWord)) continue;
        const spans = [
          ...new Set(forms.flatMap((f) => chunksFor(loaded.manifest, f))),
        ];
        const size = (ids: number[]) =>
          ids.reduce((sum, i) => sum + loaded.manifest[i][2], 0);
        const bytes = size(spans);
        if (bytes > MAX_LOOKUP_SIZE) continue;
        const complete = forms.length === key.forms.length;
        const missing = size(spans.filter((i) => !loaded.chunks.has(i)));
        if (
          !best ||
          (complete && !best.complete) ||
          (complete === best.complete &&
            (missing < best.missing ||
              (missing === best.missing && bytes < best.bytes)))
        ) {
          best = { forms, spans, complete, missing, bytes };
        }
        break;
      }
    }
    picks.set(readingId(keys), best?.forms ?? null);
    for (const i of best?.spans ?? []) chunks.add(i);
  }
  return { picks, chunks: [...chunks] };
}

function loadChunk(loaded: Loaded, i: number): Promise<void> {
  let promise = loaded.chunks.get(i);
  if (!promise) {
    promise = fetchJson<ChunkRow[]>(
      url(searchFiles.chunk(loaded.version, i)),
    ).then((rows) =>
      loaded.index.addSubsidiaries(
        rows.map(([name, owners]) => ({ name, owners })),
      ),
    );
    loaded.chunks.set(i, promise);
    // A failed chunk is forgotten, so the next search fetches it again.
    promise.catch(() => {
      if (loaded.chunks.get(i) === promise) loaded.chunks.delete(i);
    });
  }
  return promise;
}

type SearchCompaniesOptions = {
  /**
   * False to search company names, tickers and PermIDs only, without waiting
   * for any subsidiary chunk: what to show while the chunks load.
   */
  subsidiaries?: boolean;
};

async function run(
  query: string,
  options: SearchCompaniesOptions,
): Promise<CompanyHit[]> {
  const loaded = await load();
  const withSubsidiaries = options.subsidiaries !== false;
  const { picks, chunks } = withSubsidiaries
    ? plan(loaded, query)
    : { picks: new Map<string, string[] | null>(), chunks: [] };
  await Promise.all(chunks.map((i) => loadChunk(loaded, i)));
  return loaded.index
    .search(query, {
      subsidiaries: withSubsidiaries,
      subsidiaryKey: (keys) => picks.get(readingId(keys)) ?? null,
    })
    .map((hit) => ({ ...hit, company: loaded.companies[hit.company] }));
}

/**
 * Every company matching `query`, best first. If a file has gone because a
 * deploy replaced the index mid-session, starts over once on the new one.
 */
export async function searchCompanies(
  query: string,
  options: SearchCompaniesOptions = {},
): Promise<CompanyHit[]> {
  try {
    return await run(query, options);
  } catch (error) {
    if (!(error instanceof StaleVersionError)) throw error;
    loading = null;
    return run(query, options);
  }
}

/** Starts loading the company file. Call when a search box gets focus. */
export function prefetchCompanySearch(): void {
  load().catch(() => {});
}

/**
 * Starts loading the chunks `query` will need, without waiting for a
 * debounce. Safe to call on every keystroke.
 */
export function preloadCompanySearch(query: string): void {
  load()
    .then((loaded) => {
      for (const i of plan(loaded, query).chunks) {
        loadChunk(loaded, i).catch(() => {});
      }
    })
    .catch(() => {});
}

/** Every company with a page, sorted by name in code point order. */
export async function allCompanies(): Promise<CompanyRecord[]> {
  return (await load()).companies;
}
