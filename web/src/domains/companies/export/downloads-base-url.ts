/**
 * `DOWNLOADS_BASE_URL` is the downloads bucket's public origin, such as
 * `https://downloads.example.org`: https, a host, and nothing after it. File
 * URLs are built as `${base}/${path}`, so a bare host would print relative
 * links and a path or trailing slash would print wrong ones. Both the export
 * and the Downloads page check it, rather than repair it, so a bad GitHub
 * variable fails the run instead of publishing broken links.
 */
const PATTERN = /^https:\/\/[^/]+$/;

/** Why `value` is not a valid base URL, or `null` when it is. */
export function downloadsBaseUrlProblem(value: string): string | null {
  if (PATTERN.test(value)) return null;
  return (
    `DOWNLOADS_BASE_URL must be https://<host> with no path or trailing ` +
    `slash; got ${JSON.stringify(value)}.`
  );
}
