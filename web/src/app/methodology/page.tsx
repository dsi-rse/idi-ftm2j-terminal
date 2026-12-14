import { Metadata } from "next";

import { Article, ContentsSidebar, type ContentsEntry } from "@/blocks";
import { StandardPageLayout } from "@/layouts";
import {
  COMMERCIAL_DEBT_TRACKER_URL,
  PERMID_URL,
  SHAREHOLDER_TRACKER_URL,
} from "@/lib/external-links";
import { BUILD_DATE } from "@/lib/format-build-date";

/**
 * Metadata for the "Methodology" page.
 */
export const metadata: Metadata = {
  title: "Methodology | FTM2J Terminal | Inclusive Development International",
  description:
    "How FTM2J builds its dataset: which companies it covers, how records from different sources are linked, and where each section's data comes from.",
};

/**
 * The SEC's overview of who must register and report under the Exchange Act.
 */
const SEC_REPORTING_RULES_URL =
  "https://www.sec.gov/resources-small-businesses/going-public/exchange-act-reporting-registration";

/** Exchange Act Rule 3b-4, which defines a foreign private issuer. */
const FOREIGN_PRIVATE_ISSUER_URL =
  "https://www.ecfr.gov/current/title-17/chapter-II/part-240/subpart-A/subject-group-ECFR79287664c327341/section-240.3b-4";

/** The SEC's Form 13F FAQ: who files, and what a 13(f) security is. */
const SEC_13F_FAQ_URL =
  "https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/frequently-asked-questions-about-form-13f";

/** Form 8-K; General Instruction B.1 sets the four-business-day deadline. */
const FORM_8K_URL = "https://www.sec.gov/files/form8-k.pdf";

/** Form 6-K; General Instruction B asks for it promptly after home release. */
const FORM_6K_URL = "https://www.sec.gov/files/form6-k.pdf";

/** Reg S-K Item 601(b)(21), the rule that says what an Exhibit 21 must list. */
const EXHIBIT_21_RULE_URL =
  "https://www.ecfr.gov/current/title-17/section-229.601#p-229.601(b)(21)";

/**
 * The page's table of contents, shown in the side rail. Each id matches a
 * section or subsection below, so a renamed heading needs its entry here
 * renamed too. Other pages link to these ids (`/methodology#subsidiaries` from
 * About), so keep them stable.
 */
const CONTENTS: ContentsEntry[] = [
  { id: "coverage", label: "What FTM2J covers" },
  { id: "identifiers", label: "Identifiers and record linkage" },
  {
    id: "sections",
    label: "Company page sections",
    children: [
      { id: "overview", label: "Overview" },
      { id: "subsidiaries", label: "Subsidiaries" },
      { id: "shareholders", label: "Shareholders" },
      { id: "debt", label: "Commercial Debt" },
    ],
  },
  { id: "cadence", label: "Cadence" },
  { id: "limitations", label: "Limitations" },
];

/**
 * The "Methodology" page.
 */
export default function MethodologyPage() {
  return (
    <StandardPageLayout narrow sidebar={<ContentsSidebar entries={CONTENTS} />}>
      {/** ARTICLE */}
      <Article id="methodology">
        {/** HEADER */}
        <Article.Header accentBar>
          <Article.Header.Eyebrow>Methodology</Article.Header.Eyebrow>
          <Article.Header.Title>How the dataset is built</Article.Header.Title>
          <Article.Header.Lead>
            Where each part of FTM2J comes from, how records from different
            sources get linked to the same company, and what limitations the
            data has.
          </Article.Header.Lead>
        </Article.Header>

        {/** BODY */}
        <Article.Body>
          {/** WHAT FTM2J COVERS */}
          <Article.Body.Section id="coverage">
            <Article.Body.Section.Title>
              What FTM2J covers
            </Article.Body.Section.Title>
            {/* NOTE: The site prerenders at most 2,000 company pages, a
                hosting limit (MAX_COMPANY_PAGES in domains/companies/
                dataset.ts), not a data decision. Decide whether to state the
                number; the plan says scope is described in prose. */}
            <Article.Body.Section.Paragraph>
              FTM2J covers companies that file with the US Securities and
              Exchange Commission (SEC) and exist in LSEG PermID, a public
              registry of company identifiers. A company has a page in FTM2J
              when it can be matched to a PermID and has data from SEC filings
              in at least one of these categories: it reported a list of
              subsidiaries, it issued a security that was reported by an
              investor, or it announced commercial debt.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              The SEC&rsquo;s{" "}
              <Article.Body.Link href={SEC_REPORTING_RULES_URL}>
                reporting rules
              </Article.Body.Link>{" "}
              decide who has to file. Most companies file an annual report on
              one of two forms:
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.List>
              <Article.Body.Section.ListItem>
                <Article.Body.Term>Form 10-K</Article.Body.Term> is filed by
                companies organized in the US whose securities are listed on a
                US exchange, that have sold securities in an SEC-registered
                offering, or that have more than $10 million in assets and 2,000
                or more shareholders.
              </Article.Body.Section.ListItem>
              <Article.Body.Section.ListItem>
                <Article.Body.Term>Form 20-F</Article.Body.Term> is filed by
                companies organized outside the US that have registered
                securities with the SEC and qualify as a{" "}
                <Article.Body.Link href={FOREIGN_PRIVATE_ISSUER_URL}>
                  foreign private issuer
                </Article.Body.Link>
                . Foreign companies that are mostly US-owned and run from the US
                file a 10-K instead.
              </Article.Body.Section.ListItem>
            </Article.Body.Section.List>
            <Article.Body.Section.Topic title="What it does not cover">
              <Article.Body.Section.Paragraph>
                Form 40-F, which many large Canadian companies file instead of a
                20-F, is not included. Foreign companies that trade in the US
                only over the counter, and private companies with no
                SEC-registered securities, do not file the forms that are
                included.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section.Topic>
          </Article.Body.Section>

          {/** IDENTIFIERS AND LINKING */}
          <Article.Body.Section id="identifiers">
            <Article.Body.Section.Title>
              Identifiers and record linkage
            </Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              Different sources can identify the same company in different ways.
              LSEG&rsquo;s{" "}
              <Article.Body.Link href={PERMID_URL}>PermID</Article.Body.Link> is
              the common identifier used across FTM2J. LSEG assigns a PermID
              to each company it tracks, and each company page corresponds to
              one PermID. Each CIK and CUSIP in our sources is sent to LSEG to
              match to a PermID, and records matched to the same PermID appear
              on the same company page.
            </Article.Body.Section.Paragraph>
            {/* One row per identifier. A new one (LEI, FIGI) gets a row here
                once the pipeline uses it to match records. */}
            <Article.Body.Section.Table
              columns={[
                { label: "Identifier", className: "w-28" },
                { label: "What it identifies" },
                { label: "How it is used" },
                { label: "How it is matched" },
              ]}
            >
              <Article.Body.Section.TableRow>
                <Article.Body.Section.TableCell>
                  <Article.Body.Term>PermID</Article.Body.Term>
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  A company. It is a permanent ID assigned by LSEG.
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  Company identity, industry, headquarters, and listing in the
                  Overview.
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  Every other identifier is matched to a PermID.
                </Article.Body.Section.TableCell>
              </Article.Body.Section.TableRow>
              <Article.Body.Section.TableRow>
                <Article.Body.Section.TableCell>
                  <Article.Body.Term>CIK</Article.Body.Term>
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  A company, fund, or other entity that files with the SEC. The
                  SEC assigns this number.
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  A company files its annual reports (10-K or 20-F) and current
                  reports (8-K or 6-K) under its CIK. Revenue, public float,
                  subsidiaries, and debt are linked to a company via CIK.
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  LSEG matches the filer&rsquo;s name and CIK to a PermID.
                </Article.Body.Section.TableCell>
              </Article.Body.Section.TableRow>
              <Article.Body.Section.TableRow>
                <Article.Body.Section.TableCell>
                  <Article.Body.Term>CUSIP</Article.Body.Term>
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  A security, such as a class of shares or a bond. It is a
                  nine-character code for the security, instead of the company
                  itself.
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  Investors report their holdings by CUSIP on Form 13-F, so a
                  holding can be associated with its issuing company via CUSIP.
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  LSEG matches the issuer&rsquo;s name and ticker, along with
                  the CUSIP, to the PermID of the company that issued the
                  security. A company can have many CUSIPs, one for each
                  security it issues.
                </Article.Body.Section.TableCell>
              </Article.Body.Section.TableRow>
            </Article.Body.Section.Table>
            <Article.Body.Section.Paragraph>
              The Identifiers section at the bottom of each company page lists
              the company&rsquo;s PermID, CIKs, and CUSIPs used to link this
              company&rsquo;s records.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Topic title="Missing matches">
              <Article.Body.Section.Paragraph>
                Records from a CIK or CUSIP that LSEG cannot match to a PermID
                will not get linked to a company page. If a PermID has no
                matches in subsidiaries, shareholders, or debt, then it will not
                have a company page in FTM2J.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section.Topic>
          </Article.Body.Section>

          {/** COMPANY PAGE SECTIONS */}
          {/* Each card's Scope runs in the same order: how recent the data
              is, what our data leaves out, then what the reporting rules do
              not require. */}
          <Article.Body.Section id="sections">
            <Article.Body.Section.Title>
              Company page sections
            </Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              Each section of a company page has its own source and methodology.
            </Article.Body.Section.Paragraph>

            <Article.Body.Section.CardGrid>
              {/** OVERVIEW */}
              <Article.Body.Section.Card id="overview" title="Overview">
                <Article.Body.Section.CardItem label="Sources">
                  Company identity, industry, headquarters, and listing come
                  from LSEG PermID. Revenue and public float come from the
                  company&rsquo;s most recent annual report on Form 10-K or
                  20-F.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Processing">
                  Revenue and public float are read from the machine-readable
                  (inline XBRL) data in the filing. When a filing has
                  amendments, they are treated as one filing and each figure is
                  taken from the most recent occurrence. Each figure cites the
                  filing it came from.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Scope">
                  The revenue and public float are from the most recent annual
                  report in our data, and the company details are from
                  LSEG&rsquo;s latest data for the company. Figures are shown in
                  their reported currency and are not converted.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>

              {/** SUBSIDIARIES */}
              <Article.Body.Section.Card id="subsidiaries" title="Subsidiaries">
                <Article.Body.Section.CardItem label="Sources">
                  The list of subsidiaries a company attaches to its annual
                  report, which is Exhibit&nbsp;21 for 10-K filers, or
                  Exhibit&nbsp;8 for 20-F filers.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Processing">
                  Each subsidiary&rsquo;s name and location are extracted from
                  the exhibit using a large language model (LLM), then checked
                  against the original document and shown on FTM2J as filed.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Scope">
                  This section shows the list from the most recent annual report
                  in our data. The SEC&rsquo;s{" "}
                  <Article.Body.Link href={EXHIBIT_21_RULE_URL}>
                    rule for Exhibit&nbsp;21
                  </Article.Body.Link>{" "}
                  requires a company to list all subsidiaries, but it may omit
                  smaller ones that in aggregate would not count as a
                  significant subsidiary. A subsidiary is significant if it
                  makes up more than 10% of the company&rsquo;s assets, income,
                  or investment.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>

              {/** SHAREHOLDERS */}
              <Article.Body.Section.Card id="shareholders" title="Shareholders">
                <Article.Body.Section.CardItem label="Sources">
                  Institutional holdings reported on SEC Form&nbsp;13-F, and
                  holdings disclosed by European public pension funds. This is
                  the data behind the{" "}
                  <Article.Body.Link href={SHAREHOLDER_TRACKER_URL}>
                    Shareholder Tracker
                  </Article.Body.Link>
                  .
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Processing">
                  13-F holdings are read from the structured information table
                  attached to each filing. Each holding is matched to a company
                  through its CUSIP, as described in{" "}
                  <Article.Body.Link href="/methodology#identifiers">
                    Identifiers and record linkage
                  </Article.Body.Link>
                  . Pension fund holdings are collected from the reports each
                  fund publishes on its own website, which come in different
                  formats. Holdings are shown by market value in US dollars.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Scope">
                  Each holding is from the investor&rsquo;s latest report in our
                  data, not a live position. Pension funds publish less often
                  than 13-F filers, often once a year, so their holdings can be
                  older. The report date for each holding is shown inline. Only
                  investment managers with discretion over $100 million or more
                  in Section&nbsp;13(f) securities must file a 13-F, so smaller
                  institutions and individuals do not appear. See the{" "}
                  <Article.Body.Link href={SEC_13F_FAQ_URL}>
                    SEC&rsquo;s documentation on Form 13F
                  </Article.Body.Link>{" "}
                  for limitations on what 13-Fs show.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>

              {/** DEBT */}
              <Article.Body.Section.Card id="debt" title="Commercial Debt">
                <Article.Body.Section.CardItem label="Sources">
                  Loans, credit facilities, and bonds announced in SEC
                  Form&nbsp;8-K, or Form&nbsp;6-K for companies that file a
                  20-F. This is the data behind the{" "}
                  <Article.Body.Link href={COMMERCIAL_DEBT_TRACKER_URL}>
                    Commercial Debt Tracker
                  </Article.Body.Link>
                  .
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Processing">
                  Debt is typically announced in unstructured text by the
                  company that is taking on the debt, so it is extracted by an
                  automated pipeline. A classifier first picks out the passages
                  that discuss debt, and an LLM then pulls out each
                  instrument&rsquo;s details, which are checked against the
                  original text. The mentions of one instrument across filings
                  are then grouped into a single record, and the
                  instrument&rsquo;s status is calculated from the events and
                  dates in those filings.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Scope">
                  {/* NOTE: "2016 to the present" matches the earliest CDT
                    filings. CDT runs over a configured CIK list (54 "important
                    8-K filers" in the beta), not every SEC filer; once that
                    scope is settled, say so here. */}
                  FTM2J includes debt announced in filings from 2016 to the
                  present. Debt that appears only in annual or quarterly reports
                  is not included. Amounts are shown in the currency of the
                  filing and are never converted or added up. Companies that
                  file 8-Ks must announce new debt when it is material to the
                  company, which the company judges for itself, so smaller loans
                  may not be announced.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>
            </Article.Body.Section.CardGrid>
          </Article.Body.Section>

          {/** CADENCE */}
          <Article.Body.Section id="cadence">
            <Article.Body.Section.Title>Cadence</Article.Body.Section.Title>
            <Article.Body.Section.Topic title="How often sources report new data">
              <Article.Body.Section.Paragraph>
                Each source is reported on its own schedule:
              </Article.Body.Section.Paragraph>
              <Article.Body.Section.List>
                <Article.Body.Section.ListItem>
                  Annual reports (Form 10-K or 20-F), including subsidiary
                  lists, are filed once a year, a few months after the
                  company&rsquo;s fiscal year ends.
                </Article.Body.Section.ListItem>
                <Article.Body.Section.ListItem>
                  Form 13-F holdings are filed quarterly, up to 45 days after
                  the quarter ends.
                </Article.Body.Section.ListItem>
                <Article.Body.Section.ListItem>
                  Pension fund holdings are published by each fund on its own
                  schedule, often once a year.
                </Article.Body.Section.ListItem>
                <Article.Body.Section.ListItem>
                  Companies that file a 10-K must file an 8-K announcing new
                  debt within{" "}
                  <Article.Body.Link href={FORM_8K_URL}>
                    four business days
                  </Article.Body.Link>{" "}
                  of the event.
                </Article.Body.Section.ListItem>
                <Article.Body.Section.ListItem>
                  Companies that file a 20-F must file a 6-K announcing new
                  debt{" "}
                  <Article.Body.Link href={FORM_6K_URL}>
                    promptly
                  </Article.Body.Link>{" "}
                  after making it public at home.
                </Article.Body.Section.ListItem>
              </Article.Body.Section.List>
            </Article.Body.Section.Topic>
            <Article.Body.Section.Topic title="When FTM2J collects it">
              {BUILD_DATE ? (
                <Article.Body.Section.Paragraph>
                  FTM2J was last rebuilt from the latest processed data on{" "}
                  {BUILD_DATE}.
                </Article.Body.Section.Paragraph>
              ) : null}
              <Article.Body.Section.Paragraph>
                Each source is collected and processed on a scheduled pipeline,
                and the site is rebuilt from the latest processed data on a
                fixed schedule. Every record cites the filing it came from, so
                you can check how recent it is.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section.Topic>
          </Article.Body.Section>

          {/** LIMITATIONS */}
          <Article.Body.Section id="limitations">
            <Article.Body.Section.Title>Limitations</Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              FTM2J surfaces what companies and investors disclose, so it cannot
              show what does not appear in filings. Private debt, beneficial
              owners below reporting thresholds, and ownership in some
              jurisdictions will not show up in FTM2J.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              Names, amounts, and dates are shown as the source gives them.
              Records extracted by a model can contain errors. If LSEG&rsquo;s
              matches are inaccurate, records could be linked to the wrong
              company.
            </Article.Body.Section.Paragraph>

            <Article.Body.Section.Paragraph>
              Subsidiaries and lenders appear by name in the filings, without
              any formal identifiers. Therefore they are not matched to
              companies, so a subsidiary or bank that has its own page in FTM2J
              is not linked to it. Investors are not linked to their own company
              pages either.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Callout>
              FTM2J is a starting point for research, not a legal determination
              of ownership or control.
            </Article.Body.Section.Callout>
          </Article.Body.Section>
        </Article.Body>
      </Article>
    </StandardPageLayout>
  );
}
