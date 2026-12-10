import type { Company } from "@/types/domain";

import { buildCompanyZip, type CompanyZipOptions } from "./company-zip";

/**
 * Builds a company's zip off the main thread. The largest page (Alphabet,
 * ~9.5K shareholders) takes long enough to build, mostly compressing the
 * workbook, that doing it inline freezes the page for a visible moment.
 */

export type CompanyZipRequest = {
  company: Company;
  options: CompanyZipOptions;
};

export type CompanyZipResponse =
  { ok: true; bytes: Uint8Array } | { ok: false; message: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<CompanyZipRequest>) => void) | null;
  postMessage: (message: CompanyZipResponse, transfer?: Transferable[]) => void;
};

scope.onmessage = ({ data }) => {
  try {
    const bytes = buildCompanyZip(data.company, data.options);
    scope.postMessage({ ok: true, bytes }, [bytes.buffer]);
  } catch (error) {
    scope.postMessage({
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
