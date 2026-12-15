import { Metadata } from "next";

import { Article, ContentsSidebar } from "@/blocks";
import {
  SNAPSHOT_CONTENTS,
  SnapshotDownloads,
} from "@/domains/companies/blocks/snapshot-downloads";
import { readSnapshot } from "@/domains/companies/export/read-snapshot";
import { StandardPageLayout } from "@/layouts";

export const dynamic = "force-static";

/**
 * Metadata for the "Downloads" page.
 */
export const metadata: Metadata = {
  title: "Downloads | FTM2J Terminal | Inclusive Development International",
  description:
    "Download the FTM2J data as CSV and Parquet: company information, subsidiaries, shareholders and commercial debt for every company with a page.",
};

/**
 * The "Downloads" page. Every number and link comes from the latest snapshot's
 * manifest, read at build time (`readSnapshot` also fails the build when the
 * snapshot and the site cover different companies). With no snapshot it says
 * so rather than show placeholders.
 */
export default function DownloadsPage() {
  const snapshot = readSnapshot();

  return (
    <StandardPageLayout
      narrow
      sidebar={
        snapshot ? <ContentsSidebar entries={SNAPSHOT_CONTENTS} /> : undefined
      }
    >
      <Article id="downloads">
        <Article.Header accentBar>
          <Article.Header.Eyebrow>Downloads</Article.Header.Eyebrow>
          <Article.Header.Title>Download the dataset</Article.Header.Title>
          <Article.Header.Lead>
            Download the bulk data for all company pages on the site. For
            per-company downloads, visit the company page.
          </Article.Header.Lead>
        </Article.Header>

        {snapshot ? (
          <SnapshotDownloads snapshot={snapshot} />
        ) : (
          <Article.Body>
            <Article.Body.Section>
              <Article.Body.Section.Title>
                Not published yet
              </Article.Body.Section.Title>
              <Article.Body.Section.Paragraph>
                The full download has not been published with this build of the
                site. Until it is, each company page&apos;s Download button
                gives that company&apos;s data.
              </Article.Body.Section.Paragraph>
            </Article.Body.Section>
          </Article.Body>
        )}
      </Article>
    </StandardPageLayout>
  );
}
