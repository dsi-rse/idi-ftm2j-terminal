"use client";

import { useMemo, useState } from "react";

import { DownloadIcon } from "lucide-react";

import { ActionButton } from "@/components/action-button";
import type {
  CompanyZipRequest,
  CompanyZipResponse,
} from "@/domains/companies/export/company-zip.worker";
import { companyDownloadName } from "@/domains/companies/export/download-name";
import type { TableName } from "@/domains/companies/export/tables";
import { EXPORT_TABLES } from "@/domains/companies/export/tables";
import { useBuildTimestamp } from "@/hooks/use-build-date";
import { SITE_URL } from "@/lib/site-url";
import { cn } from "@/lib/utils";
import type { Company, CurrentShareholder, PageCompany } from "@/types/domain";

import { useCompanyHoldings } from "../hooks/use-company-holdings";
import type { ShareholderSummary } from "../shareholder-preview";

/** Each table's row count, computed by the server from the full record. */
export type ExpectedRows = Record<TableName, number>;

type CompanyDownloadButtonProps = {
  /** The record without its holdings, as the page ships it. */
  company: PageCompany;
  /** The holdings summary and preview the page ships in their place. */
  summary: ShareholderSummary;
  preview: CurrentShareholder[];
  /**
   * Row counts the server computed from the full record. The zip is built
   * from what the browser assembled (the record plus the holdings it loaded),
   * so a short list would come up short without anyone noticing. The button
   * compares the two and refuses to download when they differ.
   */
  expectedRows: ExpectedRows;
};

/** Rows the browser holds that differ from what the server counted, as a sentence, or null. */
function rowMismatch(
  company: Company,
  expectedRows: ExpectedRows,
): string | null {
  for (const table of EXPORT_TABLES) {
    const got = table.rowCount(company);
    const want = expectedRows[table.name];
    if (got !== want) {
      return `this page holds ${got} of ${want} ${table.name.replaceAll("_", " ")} rows`;
    }
  }
  return null;
}

/** Saves bytes as a file through a temporary link, then releases the object URL. */
function saveFile(bytes: Uint8Array, filename: string): void {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke on the next task: some browsers start the download asynchronously.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Builds the zip in a worker, so even the largest company does not freeze the page. */
function buildInWorker(request: CompanyZipRequest): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("../export/company-zip.worker.ts", import.meta.url),
    );
    worker.onmessage = ({ data }: MessageEvent<CompanyZipResponse>) => {
      worker.terminate();
      if (data.ok) resolve(data.bytes);
      else reject(new Error(data.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "The download worker failed."));
    };
    worker.postMessage(request);
  });
}

/** The same build on the main thread, for a browser that cannot start the worker. */
async function buildInline(request: CompanyZipRequest): Promise<Uint8Array> {
  const { buildCompanyZip } =
    await import("@/domains/companies/export/company-zip");
  return buildCompanyZip(request.company, request.options);
}

/**
 * Downloads this company's data as a zip: four CSVs, the same tables as an
 * Excel workbook, and the data dictionary. Built in the browser from the
 * record the page has, plus the company's full holdings list, which the page
 * doesn't carry for a large company: it shares the Shareholders section's
 * load (`useCompanyHoldings`) and waits for it. The export code loads on
 * first click, in a worker, so it is neither in the page bundle nor on the
 * main thread.
 */
export function CompanyDownloadButton({
  company: pageCompany,
  summary,
  preview,
  expectedRows,
}: CompanyDownloadButtonProps) {
  const holdings = useCompanyHoldings(pageCompany.permId, summary.count, preview);
  const company = useMemo<Company>(
    () => ({ ...pageCompany, currentShareholders: holdings.holdings }),
    [pageCompany, holdings.holdings],
  );
  const waiting = holdings.status === "loading";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The UTC day the site was built, `YYYY-MM-DD`; names the zip and heads its
  // dictionary. It loads from `public/build.json` (see `useBuildTimestamp`)
  // rather than being inlined, so pages stay identical between builds. The
  // reader's clock is only a fallback if it has not loaded.
  const builtAt = useBuildTimestamp();
  const buildDay = (builtAt ?? new Date().toISOString()).slice(0, 10);

  async function handleClick() {
    setError(null);
    if (holdings.status === "error") {
      holdings.retry();
      setError(
        "This company's holdings could not be loaded, so the download would " +
          "be incomplete. Trying again; click Download once they load.",
      );
      return;
    }
    const mismatch = rowMismatch(company, expectedRows);
    if (mismatch) {
      setError(
        `Download unavailable: ${mismatch}. Reload the page and try again.`,
      );
      return;
    }
    setBusy(true);
    const request: CompanyZipRequest = {
      company,
      options: { siteUrl: SITE_URL, buildDate: buildDay },
    };
    try {
      let bytes: Uint8Array;
      try {
        bytes = await buildInWorker(request);
      } catch (workerError) {
        console.warn(
          "Building the zip in a worker failed; retrying inline.",
          workerError,
        );
        bytes = await buildInline(request);
      }
      saveFile(bytes, `${companyDownloadName(company, buildDay)}.zip`);
    } catch (cause) {
      console.error(cause);
      setError("Download failed. Reload the page and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex items-center">
      <ActionButton
        icon={DownloadIcon}
        label={busy ? "Preparing…" : waiting ? "Loading holdings…" : "Download"}
        onClick={handleClick}
        disabled={busy || waiting}
        aria-label={`Download data for ${company.name} (zip of CSV, Excel and data dictionary)`}
        title="Download this company's data: CSV, Excel and a data dictionary"
      />
      {error && (
        <p
          role="alert"
          className={cn(
            "absolute right-0 top-full z-20 mt-2 w-72 rounded-card border border-muted/40 bg-background p-2",
            "type-caption text-foreground",
          )}
        >
          {error}
        </p>
      )}
    </div>
  );
}
