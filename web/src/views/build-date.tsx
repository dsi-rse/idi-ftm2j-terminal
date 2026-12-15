"use client";

import { Article, Footer as FooterBlock } from "@/blocks";
import { useBuildDate } from "@/hooks/use-build-date";
import { formatCitation } from "@/lib/format-citation";

/*
 * The places that show the build date, as small client components. The date
 * loads in the browser from `public/build.json` (see `useBuildDate`), so it
 * cannot be read by the server-rendered footer and pages directly. Each one
 * renders nothing in place of the date until it arrives.
 */

/** The footer's "Last updated {date}" line. */
export function FooterBuildDate() {
  const date = useBuildDate();
  return date ? <FooterBlock.LastUpdated date={date} /> : null;
}

/** The Methodology page's sentence naming the last rebuild. */
export function RebuildDateParagraph() {
  const date = useBuildDate();
  return date ? (
    <Article.Body.Section.Paragraph>
      FTM2J was last rebuilt from the latest processed data on {date}.
    </Article.Body.Section.Paragraph>
  ) : null;
}

/**
 * The About page's suggested citation for the whole site. Shown without the
 * "Data as of" clause until the date loads.
 */
export function SiteCitation() {
  const date = useBuildDate();
  return (
    <Article.Body.Section.Citation>
      {formatCitation({ buildDate: date })}
    </Article.Body.Section.Citation>
  );
}
