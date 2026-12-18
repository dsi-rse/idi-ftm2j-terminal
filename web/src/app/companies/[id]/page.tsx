import { Metadata } from "next";

import { CompanyDebtSection } from "@/domains/companies/blocks/company-debt-section";
import {
  CompanyDownloadButton,
  type ExpectedRows,
} from "@/domains/companies/blocks/company-download-button";
import { CompanyHeader } from "@/domains/companies/blocks/company-header";
import { CompanyIdentifiersSection } from "@/domains/companies/blocks/company-identifiers-section";
import { CompanyOverviewSection } from "@/domains/companies/blocks/company-overview-section";
import { CompanyShareholdersSection } from "@/domains/companies/blocks/company-shareholders-section";
import { CompanyTabs } from "@/domains/companies/blocks/company-tabs";
import { CompanySubsidiariesSection } from "@/domains/companies/blocks/company-subsidiaries-section";
import { RecentlyViewedTracker } from "@/domains/companies/blocks/recently-viewed-tracker";
import {
  CompanyInspectorOpener,
  CompanySearchDrawer,
} from "@/domains/companies/blocks/search-drawer";
import {
  browsePage,
  findCompany,
  selectedIndex,
} from "@/domains/companies/dataset";
import { EXPORT_TABLES } from "@/domains/companies/export/tables";
import {
  shareholderPreview,
  shareholderSummary,
} from "@/domains/companies/shareholder-preview";
import { StandardPageLayout, TerminalShell } from "@/layouts";
import type { Company, PageCompany } from "@/types/domain";

export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  return selectedIndex().map((entry) => ({ id: entry.permId }));
}

type CompanyPageParams = {
  params: Promise<{ id: string }>;
};

/**
 * Metadata for a company page: the company's name leads the tab title, so a
 * reader with several companies open can tell the tabs apart.
 */
export async function generateMetadata({
  params,
}: CompanyPageParams): Promise<Metadata> {
  const { id } = await params;
  const name = findCompany(id)?.name ?? "Company not found";
  return {
    title: `${name} | FTM2J Terminal | Inclusive Development International`,
    description: `Subsidiaries, shareholders, and commercial debt of ${name}, drawn from public filings.`,
  };
}

/**
 * Each download table's row count, from the full record as the build read it.
 *
 * The page doesn't ship every holding (see `pageCompany`), so the download
 * button zips the record it receives plus the holdings it loads in the
 * browser. These counts travel separately, as a small prop, and the button
 * refuses to download when what the browser assembled holds fewer rows. They
 * must keep coming from the untrimmed record, or that guard checks nothing.
 */
function expectedRows(company: Company): ExpectedRows {
  return Object.fromEntries(
    EXPORT_TABLES.map((table) => [table.name, table.rowCount(company)]),
  ) as ExpectedRows;
}

/**
 * The record as client components receive it: everything but the holdings,
 * which are nearly all of a large company's record and would otherwise be
 * serialized into the page by every client component handed it. The
 * Shareholders section gets a summary and preview instead.
 */
function pageCompany(company: Company): PageCompany {
  // Destructured only to leave it out of `rest`.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { currentShareholders, ...rest } = company;
  return rest;
}

const CompanyPage = async ({ params }: CompanyPageParams) => {
  const { id } = await params;
  const company = findCompany(id);
  if (!company) {
    return (
      <StandardPageLayout>
        <div className="py-16 text-center text-muted">
          <p className="text-sm">Company not found.</p>
        </div>
      </StandardPageLayout>
    );
  }

  const record = pageCompany(company);
  const holdings = company.currentShareholders;
  const summary = shareholderSummary(holdings);
  const preview = shareholderPreview(holdings);

  return (
    <TerminalShell
      sidebar={<CompanySearchDrawer activePage={browsePage(company.permId)} />}
    >
      <RecentlyViewedTracker
        company={{
          permId: company.permId,
          companyName: company.name,
          sector: company.currentIndustry?.name,
          country: company.hqCountry ?? undefined,
          tickers: company.currentListing?.ticker
            ? [company.currentListing.ticker]
            : [],
        }}
      />
      <div className="relative flex flex-1 w-full">
        <CompanyInspectorOpener />
        {/* pb-4 matches the gap between sections, so the last card sits as far
            from the footer rule as it does from the card above it. pt-6 clears
            the title's cap height from the nav bar's bottom rule. */}
        <main className="flex-1 min-w-0 flex flex-col gap-4 px-4 pt-6 pb-4 md:pl-8 md:pr-4">
          <CompanyHeader company={record} />
          <CompanyTabs
            companyName={company.name}
            actions={
              <CompanyDownloadButton
                company={record}
                summary={summary}
                preview={preview}
                expectedRows={expectedRows(company)}
              />
            }
          />
          <div className="flex flex-col gap-4">
            <CompanyOverviewSection
              company={record}
              shareholderCount={summary.count}
            />
            <CompanySubsidiariesSection company={record} />
            <CompanyShareholdersSection
              permId={company.permId}
              summary={summary}
              preview={preview}
            />
            <CompanyDebtSection company={record} />
            <CompanyIdentifiersSection company={record} />
          </div>
        </main>
      </div>
    </TerminalShell>
  );
};

export default CompanyPage;
