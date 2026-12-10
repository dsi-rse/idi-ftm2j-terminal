import { foldDiacritics } from "./fold-diacritics";

/**
 * A lowercase ASCII-ish slug for file names: `"Société Générale S.A."` →
 * `"societe-generale-s-a"`. Diacritics are folded, every run of characters
 * other than `a-z` and `0-9` becomes one `-`, and leading and trailing `-` are
 * trimmed. Longer than `maxLength`, it is cut at the last `-` that fits, so a
 * word is never split (unless the first word alone is too long).
 *
 * May return `""` (a name with no Latin letters or digits); callers pick
 * their own fallback.
 */
export function slugify(value: string, maxLength = 60): string {
  const slug = foldDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= maxLength) return slug;
  // A `-` right after the cut means the cut already falls between words.
  if (slug[maxLength] === "-") return slug.slice(0, maxLength);
  const lastBreak = slug.lastIndexOf("-", maxLength);
  return lastBreak > 0 ? slug.slice(0, lastBreak) : slug.slice(0, maxLength);
}
