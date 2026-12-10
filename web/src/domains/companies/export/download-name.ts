import { slugify } from "@/lib/slugify";
import type { Company } from "@/types/domain";

/**
 * The base name of one company's download, shared by the zip and the workbook
 * inside it: the company name as a slug, then the build date, e.g.
 * `alphabet-inc-2026-12-10`. A name that slugs to nothing (no Latin letters or
 * digits) falls back to the PermID.
 *
 * Its own module, apart from `company-zip.ts`, so the download button can name
 * the file without loading the zip and workbook writers up front.
 */
export function companyDownloadName(
  company: Pick<Company, "name" | "permId">,
  buildDate: string,
): string {
  return `${slugify(company.name) || company.permId}-${buildDate}`;
}
