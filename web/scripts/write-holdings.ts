/**
 * Writes each large company's full holdings list to `public/holdings/`, where
 * the site serves it as a static file and the Shareholders section fetches it
 * (`useCompanyHoldings`). Run by the `build` script before `next build`, and by
 * `dev` when the folder is missing.
 *
 * The page itself carries only a summary and a preview (see
 * `src/domains/companies/shareholder-preview.ts`), so a company gets a file only
 * if it has a page and more holdings than its page keeps. The decision is read
 * from the index, so only those companies' detail files are opened.
 *
 * Output is deterministic: the holdings in the table's default order, compact,
 * with no timestamps. Unchanged data gives byte-identical files, so a deploy
 * skips uploading them.
 *
 * Environment:
 * - `INPUT_DATA_DIR`: the dataset build output, `index.ndjson` + `detail/`.
 *   Read from `.env.local` locally (the scripts pass `--env-file-if-exists`),
 *   and from the environment in CI. Without it there is no dataset, so the
 *   site builds no company pages and there is nothing to write: the script
 *   says so and exits cleanly, as the rest of the site does without data. In
 *   CI (`CI` set) it fails instead, since a deploy without data is a mistake.
 *
 * Flags:
 * - `--if-missing`: do nothing if `public/holdings` already exists. For `dev`,
 *   so starting the dev server doesn't rewrite thousands of files every time.
 *   Run `pnpm holdings` after switching datasets.
 */
import fs from "node:fs";
import path from "node:path";

import { readCompanyDetail, selectedIndex } from "@/domains/companies/dataset";
import {
  hasHoldingsFile,
  holdingsPath,
} from "@/domains/companies/shareholder-preview";
import { sortByValue } from "@/domains/companies/shareholder-sort";

// Relative to the working directory, which is `web/` under every pnpm script.
const PUBLIC_DIR = path.resolve("public");
const OUT_DIR = path.join(PUBLIC_DIR, "holdings");

function main(): void {
  if (process.argv.includes("--if-missing") && fs.existsSync(OUT_DIR)) return;
  if (!process.env.INPUT_DATA_DIR) {
    if (process.env.CI) {
      console.error(
        "write-holdings: INPUT_DATA_DIR is not set. A CI build needs the " +
          "dataset, or the site would deploy with no company pages.",
      );
      process.exit(1);
    }
    // Nothing is written, so a later `dev` with data still runs the script.
    console.log(
      "write-holdings: INPUT_DATA_DIR is not set, so there are no company " +
        "pages and no holdings files to write.",
    );
    return;
  }

  // Cleared first: a company that lost its holdings, or its page, must not
  // keep serving an old file.
  fs.rmSync(OUT_DIR, { recursive: true, force: true });

  let files = 0;
  let bytes = 0;
  for (const entry of selectedIndex()) {
    if (!hasHoldingsFile(entry.shareholderCount)) continue;
    const company = readCompanyDetail(entry.permId);
    if (!company) continue;
    const body = JSON.stringify(sortByValue(company.currentShareholders));
    const file = path.join(PUBLIC_DIR, holdingsPath(entry.permId));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    files += 1;
    bytes += Buffer.byteLength(body);
  }
  console.log(
    `write-holdings: wrote ${files.toLocaleString("en-US")} holdings files ` +
      `(${(bytes / 1e6).toFixed(0)} MB) to public/holdings.`,
  );
}

main();
