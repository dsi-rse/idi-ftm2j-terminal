import { Metadata } from "next";

import { Article, ContentsSidebar, type ContentsEntry } from "@/blocks";
import { StandardPageLayout } from "@/layouts";
import { formatCitation } from "@/lib/format-citation";

/**
 * Metadata for the "About" page.
 */
export const metadata: Metadata = {
  title: "About | FTM2J Terminal | Inclusive Development International",
  description:
    "What FTM2J is, how to use it, and who built it: a free database tracing the subsidiaries, shareholders, and commercial debt of publicly traded companies.",
};

/**
 * The Commercial Debt Tracker's public demo, the same deployment each debt
 * instrument links into (`CDT_DASHBOARD_URL` in `jobs/constants.py`). The
 * footer and Methodology link it too; change all four together.
 */
const COMMERCIAL_DEBT_TRACKER_URL =
  "https://cdt-demo.uchicago-dsi.org/";

/** The University of Chicago Data Science Institute, IDI's partner on FTM2J. */
const DSI_URL = "https://datascience.uchicago.edu/";

/** LSEG PermID, the public registry whose IDs key each company page. */
const PERMID_URL = "https://permid.org/";

/**
 * The page's table of contents, shown in the side rail. Each id matches a
 * section or subsection below, so a renamed heading needs its entry here
 * renamed too.
 */
const CONTENTS: ContentsEntry[] = [
  { id: "about-ftm2j", label: "About FTM2J" },
  {
    id: "how-to-use",
    label: "How to use FTM2J",
    children: [
      { id: "using-the-site", label: "Using the site" },
      { id: "company-page", label: "The company page" },
    ],
  },
  { id: "mission", label: "Our mission" },
  { id: "cite", label: "How to cite" },
];

/**
 * The "About" page.
 */
export default function AboutPage() {
  return (
    <StandardPageLayout narrow sidebar={<ContentsSidebar entries={CONTENTS} />}>
      {/** ARTICLE */}
      <Article id="about">
        {/** HEADER */}
        <Article.Header accentBar>
          <Article.Header.Eyebrow>About</Article.Header.Eyebrow>
          <Article.Header.Title>
            Following the money to justice
          </Article.Header.Title>
          <Article.Header.Lead>
            FTM2J brings together scattered corporate disclosures to reveal the
            relationships that connect a company to its subsidiaries, its
            shareholders, and the banks that finance it.
          </Article.Header.Lead>
        </Article.Header>

        {/** BODY */}
        <Article.Body>
          {/** ABOUT FTM2J */}
          <Article.Body.Section id="about-ftm2j">
            <Article.Body.Section.Title>About FTM2J</Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              FTM2J is a free, open research database that includes information
              about publicly traded companies. It consolidates information about
              companies whose details are spread across separate filings or
              hidden in dense filing text into one unified view. All data is
              drawn from public sources, primarily filings with the US
              Securities and Exchange Commission (SEC).
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              FTM2J is designed to be a resource for investigative journalists,
              researchers, legal teams, and communities adversely affected by
              corporate activity: anyone who needs to understand who is behind a
              project, who profits from it, and who pays for it.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              FTM2J is built from filings that companies and investors have been
              required to disclose, so coverage can vary between companies. For
              more details about the dataset, see our{" "}
              <Article.Body.Link href="/methodology">
                Methodology
              </Article.Body.Link>{" "}
              page.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Callout>
              FTM2J is an independent research project. Inclusion of a company
              in the database does not imply any finding of wrongdoing.
            </Article.Body.Section.Callout>
          </Article.Body.Section>

          {/** HOW TO USE FTM2J */}
          <Article.Body.Section id="how-to-use">
            <Article.Body.Section.Title>
              How to use FTM2J
            </Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              The data in FTM2J is organized by company. Each company has its
              own page, and everything the database holds about that company is
              gathered there.
            </Article.Body.Section.Paragraph>

            {/** USING THE SITE */}
            <Article.Body.Section.Subtitle id="using-the-site">
              Using the site
            </Article.Body.Section.Subtitle>
            <Article.Body.Section.Topic title="Search for a company">
              <Article.Body.Section.Paragraph>
                Use the search bar on the home page to find a company. You can
                search by company name, ticker, or{" "}
                <Article.Body.Link href={PERMID_URL}>PermID</Article.Body.Link>,
                or by the name of one of its subsidiaries. Searching by
                subsidiary is useful when you want to know the parent company of
                a project or a local operator. The results show the parent
                company, with the matching subsidiary listed beneath it.
              </Article.Body.Section.Paragraph>
              <Article.Body.Section.Paragraph>
                You can return to search from anywhere on the site using the
                magnifying glass in the navigation bar.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section.Topic>
            <Article.Body.Section.Topic title="Save a company">
              <Article.Body.Section.Paragraph>
                Click the star next to a company in the search results to save
                it for later. Your saved companies and recently viewed companies
                appear under the <Article.Body.Term>Saved</Article.Body.Term>{" "}
                and <Article.Body.Term>Recent</Article.Body.Term> tabs in the
                search panel, so you can easily switch between company pages.
                These are stored locally in your browser and are never sent to a
                server.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section.Topic>
            <Article.Body.Section.Topic title="Download the data">
              <Article.Body.Section.Paragraph>
                Bulk datasets are available on the{" "}
                <Article.Body.Link href="/downloads">
                  Downloads
                </Article.Body.Link>{" "}
                page.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section.Topic>

            {/** THE COMPANY PAGE */}
            <Article.Body.Section.Subtitle id="company-page">
              The company page
            </Article.Body.Section.Subtitle>
            <Article.Body.Section.Paragraph>
              A company page is made up of the sections below. Every data point
              on the page has a citation that links to the document it was found
              in. Because FTM2J reproduces what is reported in filings, we
              recommend checking the original document before citing a specific
              figure.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.CardGrid>
              <Article.Body.Section.Card title="Overview">
                <Article.Body.Section.CardItem label="What it shows">
                  Top-level information about the company, including its ticker
                  and exchange, headquarters, and industry, along with revenue
                  and public float for companies that file annual reports with
                  the SEC.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Why it matters">
                  You can see the company&rsquo;s size and sector at a glance
                  before you dig into the rest of its data.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Keep in mind">
                  Figures are in the reported currency. Revenue and public float
                  are only shown for companies that file a 10-K or 20-F.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>

              <Article.Body.Section.Card title="Subsidiaries">
                <Article.Body.Section.CardItem label="What it shows">
                  The name and location of subsidiaries the company listed in
                  its most recent annual report.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Why it matters">
                  The list links a local operation to the company that controls
                  it, and shows where that company has set up subsidiaries.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Keep in mind">
                  Companies have discretion over what they report, and many
                  leave out smaller subsidiaries. Our{" "}
                  <Article.Body.Link href="/methodology#subsidiaries">
                    Methodology
                  </Article.Body.Link>{" "}
                  page explains what they&rsquo;re required to include.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>

              <Article.Body.Section.Card title="Shareholders">
                <Article.Body.Section.CardItem label="What it shows">
                  The institutions that report owning the company&rsquo;s stock,
                  including asset managers that file SEC Form&nbsp;13-F and
                  public pension funds.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Why it matters">
                  Shareholders have a stake in a company&rsquo;s decisions.
                  Public pension funds invest on behalf of public employees, and
                  many have responsible-investment policies.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Keep in mind">
                  Holdings are reported quarterly, so they are a snapshot rather
                  than a live position. Holdings are reported by the
                  shareholder, so only large shareholders above the SEC&rsquo;s
                  reporting threshold will appear.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>

              <Article.Body.Section.Card title="Commercial Debt">
                <Article.Body.Section.CardItem label="What it shows">
                  Loans, credit facilities, and bonds the company has announced
                  in SEC filings, with the amount, currency, status, and
                  involved parties. Each links to its record in the{" "}
                  <Article.Body.Link href={COMMERCIAL_DEBT_TRACKER_URL}>
                    Commercial Debt Tracker
                  </Article.Body.Link>
                  .
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Why it matters">
                  Lenders may have leverage over a company&rsquo;s decisions.
                  Many banks have adopted environmental and social policies, and
                  knowing which ones finance a company lets you measure their
                  lending against those commitments.
                </Article.Body.Section.CardItem>
                <Article.Body.Section.CardItem label="Keep in mind">
                  Debt the filings show as repaid, matured, or otherwise closed
                  is hidden by default. Use the toggle under the table to show
                  it.
                </Article.Body.Section.CardItem>
              </Article.Body.Section.Card>
            </Article.Body.Section.CardGrid>
            <Article.Body.Section.Paragraph>
              At the bottom of the page, an{" "}
              <Article.Body.Term>Identifiers</Article.Body.Term> section lists
              the company&rsquo;s IDs in different databases and filings used to
              construct the page, which are useful for doing further research. A
              company can have more than one CIK or CUSIP. Our{" "}
              <Article.Body.Link href="/methodology#identifiers">
                Methodology
              </Article.Body.Link>{" "}
              page explains how these IDs link records to a company.
            </Article.Body.Section.Paragraph>
          </Article.Body.Section>

          {/** OUR MISSION */}
          <Article.Body.Section id="mission">
            <Article.Body.Section.Title>Our mission</Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              Communities facing a harmful project may have little leverage over
              the company running it, but they often find that its parent
              company, its shareholders, and its lenders are more responsive to
              public pressure than the operator itself. FTM2J helps advocates
              find those pressure points by tracing the ownership and financing
              behind a project, from the operation on the ground to the
              institutions that own and fund it.
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              For guidance on finding those pressure points and using what you
              find in advocacy, see{" "}
              <Article.Body.Link href="https://www.followingthemoney.org/">
                Following the Money to Justice
              </Article.Body.Link>
              .
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              FTM2J is a collaborative project between Inclusive Development
              International and the{" "}
              <Article.Body.Link href={DSI_URL}>
                University of Chicago Data Science Institute
              </Article.Body.Link>
              . It is part of an open-source initiative at the Data Science
              Institute, and its code is available on{" "}
              <Article.Body.Link href="https://github.com/dsi-rse/idi-ftm2j-terminal">
                GitHub
              </Article.Body.Link>
              .
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.Paragraph>
              FTM2J is one of a family of IDI tools for following the money:
            </Article.Body.Section.Paragraph>
            <Article.Body.Section.List>
              <Article.Body.Section.ListItem>
                <Article.Body.Link href="https://debit.inclusivedevelopment.net/">
                  DeBIT
                </Article.Body.Link>{" "}
                tracks investment projects disclosed by development finance
                institutions.
              </Article.Body.Section.ListItem>
              <Article.Body.Section.ListItem>
                <Article.Body.Link href="https://sharetracker.inclusivedevelopment.net/">
                  Shareholder Tracker
                </Article.Body.Link>{" "}
                shows who holds shares in a given company.
              </Article.Body.Section.ListItem>
              <Article.Body.Section.ListItem>
                <Article.Body.Link href={COMMERCIAL_DEBT_TRACKER_URL}>
                  Commercial Debt Tracker
                </Article.Body.Link>{" "}
                follows the loans and bonds companies take on.
              </Article.Body.Section.ListItem>
            </Article.Body.Section.List>
            <Article.Body.Section.Paragraph>
              Inclusive Development International supports communities around
              the world to defend their rights and resources in the face of
              harmful corporate activities.{" "}
              <Article.Body.Link href="https://www.inclusivedevelopment.net/">
                Learn more about IDI
              </Article.Body.Link>
              .
            </Article.Body.Section.Paragraph>
          </Article.Body.Section>

          {/** HOW TO CITE */}
          <Article.Body.Section id="cite">
            <Article.Body.Section.Title>How to cite</Article.Body.Section.Title>
            <Article.Body.Section.Paragraph>
              If you use FTM2J in your research or reporting, please cite it as
              follows:
            </Article.Body.Section.Paragraph>
            {/* The site URL joins the citation once there is a production
                domain. Without a build date the line drops the "Data as of"
                clause rather than print a placeholder. */}
            <Article.Body.Section.Citation>
              {formatCitation()}
            </Article.Body.Section.Citation>
          </Article.Body.Section>
        </Article.Body>
      </Article>
    </StandardPageLayout>
  );
}
