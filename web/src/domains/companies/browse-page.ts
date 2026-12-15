/**
 * Rows per page in the search rail's ALL tab.
 *
 * Its own module rather than a constant in `use-all-companies-search.ts`: that
 * file is `"use client"`, so the build-time reader in `dataset.ts` cannot
 * import a value from it, and both need the same number to agree on which page
 * holds a company.
 */
export const PAGE_SIZE = 10;
