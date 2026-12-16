/**
 * The subdirectory bucket for a PermID's per-company files: its detail record
 * in the dataset, and its holdings file on the site. A two-character prefix,
 * so no single directory holds every company.
 *
 * Mirrors `index_shard` in `jobs/output.py`; if one changes, the other must.
 * Kept apart from `dataset.ts`, which reads files and is server-only, so the
 * browser can build a holdings URL from the same rule.
 */
export function detailShard(permId: string): string {
  return permId.length >= 2 ? permId.slice(0, 2) : "_";
}
