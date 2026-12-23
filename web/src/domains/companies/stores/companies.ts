import { del, get, set } from "idb-keyval";
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

const MAX_RECENTLY_VIEWED = 20;

export type CompanySearchMeta = {
  permId: string;
  companyName: string;
  sector?: string;
  country?: string;
  tickers?: string[];
};

export type RecentlyViewedEntry = CompanySearchMeta & {
  viewedAt: number;
};

/**
 * Narrows whatever a caller hands the store to exactly the fields that get
 * persisted.
 *
 * Callers pass search results, which carry more than this type declares —
 * `CompanySearchResultItem` adds segments and the subsidiary a result matched
 * through. TypeScript permits that (excess-property checks do not apply to a
 * variable passed as an argument) and the extra fields would then be written
 * straight to IndexedDB, where nothing ever reads it: the Recent and Saved tabs
 * search only the fields kept here (see `filterStoredCompanies`), never
 * subsidiaries.
 *
 * So the boundary is enforced here, once, rather than trusted to every call
 * site. Persisted records stay small no matter what gets handed in.
 */
function toSearchMeta(company: CompanySearchMeta): CompanySearchMeta {
  return {
    permId: company.permId,
    companyName: company.companyName,
    sector: company.sector,
    country: company.country,
    tickers: company.tickers,
  };
}

export type CompanyTab = "all" | "recent" | "saved";

/** Default and bounds, in px, of the company search rail at `md` and above. */
export const INSPECTOR_WIDTH_DEFAULT = 312;
export const INSPECTOR_WIDTH_MIN = 240;
export const INSPECTOR_WIDTH_MAX = 560;

export function clampInspectorWidth(width: number): number {
  return Math.min(INSPECTOR_WIDTH_MAX, Math.max(INSPECTOR_WIDTH_MIN, width));
}

const idbStorage: StateStorage = {
  getItem: async (name) => (await get(name)) ?? null,
  setItem: async (name, value) => {
    await set(name, value);
  },
  removeItem: async (name) => {
    await del(name);
  },
};

type CompaniesState = {
  bookmarked: CompanySearchMeta[];
  recentlyViewed: RecentlyViewedEntry[];
  addBookmark: (company: CompanySearchMeta) => void;
  removeBookmark: (permId: string) => void;
  isBookmarked: (permId: string) => boolean;
  addRecentlyViewed: (company: CompanySearchMeta) => void;
  removeRecentlyViewed: (permId: string) => void;
  isRecentlyViewed: (permId: string) => boolean;

  searchQuery: string;
  activeTab: CompanyTab;
  allPage: number;
  recentPage: number;
  savedPage: number;
  isInspectorOpen: boolean;
  /**
   * Whether the rail shows as a full-screen sheet below `md`. Closed by
   * default and never persisted: on a phone the sheet hides the whole page,
   * so it opens only on request and closes again once a company is chosen.
   */
  isMobileInspectorOpen: boolean;
  /** Width of the rail at `md`+ while open, in px. Persisted. */
  inspectorWidth: number;
  /**
   * Set when another surface hands its query to the rail (the landing
   * popup's "See all"); the rail focuses its search box and clears it. Never
   * persisted.
   */
  railFocusRequested: boolean;
  setSearchQuery: (q: string) => void;
  setActiveTab: (t: CompanyTab) => void;
  setPage: (tab: CompanyTab, page: number) => void;
  setInspectorOpen: (open: boolean) => void;
  setMobileInspectorOpen: (open: boolean) => void;
  setInspectorWidth: (width: number) => void;
  setRailFocusRequested: (requested: boolean) => void;
};

export const useCompaniesStore = create<CompaniesState>()(
  persist(
    (set, get) => ({
      bookmarked: [],
      recentlyViewed: [],

      addBookmark: (company) =>
        set((state) =>
          state.bookmarked.some((c) => c.permId === company.permId)
            ? state
            : { bookmarked: [...state.bookmarked, toSearchMeta(company)] },
        ),

      removeBookmark: (permId) =>
        set((state) => ({
          bookmarked: state.bookmarked.filter((c) => c.permId !== permId),
        })),

      isBookmarked: (permId) =>
        get().bookmarked.some((c) => c.permId === permId),

      addRecentlyViewed: (company) =>
        set((state) => ({
          recentlyViewed: [
            { ...toSearchMeta(company), viewedAt: Date.now() },
            ...state.recentlyViewed.filter((c) => c.permId !== company.permId),
          ].slice(0, MAX_RECENTLY_VIEWED),
        })),

      removeRecentlyViewed: (permId) =>
        set((state) => ({
          recentlyViewed: state.recentlyViewed.filter(
            (c) => c.permId !== permId,
          ),
        })),

      isRecentlyViewed: (permId) =>
        get().recentlyViewed.some((c) => c.permId === permId),

      searchQuery: "",
      activeTab: "all",
      allPage: 1,
      recentPage: 1,
      savedPage: 1,
      // Open by default: the search rail is part of the terminal layout, not
      // an occasional overlay. Below `md` the rail is a full-screen sheet with
      // its own state, `isMobileInspectorOpen`, which starts closed.
      isInspectorOpen: true,
      isMobileInspectorOpen: false,
      inspectorWidth: INSPECTOR_WIDTH_DEFAULT,
      railFocusRequested: false,
      // Every tab filters on the query, so a new one starts each at page 1.
      setSearchQuery: (q) =>
        set({ searchQuery: q, allPage: 1, recentPage: 1, savedPage: 1 }),
      setActiveTab: (t) => set({ activeTab: t }),
      setPage: (tab, page) =>
        set(
          tab === "all"
            ? { allPage: page }
            : tab === "recent"
              ? { recentPage: page }
              : { savedPage: page },
        ),
      setInspectorOpen: (open) => set({ isInspectorOpen: open }),
      setMobileInspectorOpen: (open) => set({ isMobileInspectorOpen: open }),
      setInspectorWidth: (width) =>
        set({ inspectorWidth: clampInspectorWidth(Math.round(width)) }),
      setRailFocusRequested: (requested) =>
        set({ railFocusRequested: requested }),
    }),
    {
      name: "companies-store",
      version: 3,
      storage: createJSONStorage(() => idbStorage),
      // A key absent from an older persisted record falls back to its
      // default on merge, so adding one here needs no version bump.
      partialize: (s) => ({
        bookmarked: s.bookmarked,
        recentlyViewed: s.recentlyViewed,
        inspectorWidth: s.inspectorWidth,
      }),
      migrate: (persisted, version) => {
        if (version < 3) {
          return { bookmarked: [], recentlyViewed: [] };
        }
        return persisted as {
          bookmarked: [];
          recentlyViewed: [];
          inspectorWidth?: number;
        };
      },
    },
  ),
);
