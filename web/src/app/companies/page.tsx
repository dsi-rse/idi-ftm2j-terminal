import { Metadata } from "next";

import { CompaniesIndex } from "@/domains/companies/blocks/companies-index";
import {
  CompanyInspectorOpener,
  CompanySearchDrawer,
} from "@/domains/companies/blocks/search-drawer";
import { TerminalShell } from "@/layouts";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Companies | FTM2J Terminal | Inclusive Development International",
  description:
    "Search the subsidiaries, shareholders, and commercial debt of the world's largest companies, drawn from public filings.",
};

/**
 * The company search rail with no company open: where the navbar's search
 * link and the landing popup's "See all" land.
 */
export default function CompaniesPage() {
  return (
    <TerminalShell sidebar={<CompanySearchDrawer />}>
      <div className="relative flex flex-1 w-full">
        <CompanyInspectorOpener />
        <main className="flex-1 min-w-0 flex flex-col px-4 pt-6 pb-4 md:pl-8 md:pr-4">
          <CompaniesIndex />
        </main>
      </div>
    </TerminalShell>
  );
}
