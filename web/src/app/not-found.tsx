import { Metadata } from "next";

import { Article } from "@/blocks";
import { StandardPageLayout } from "@/layouts";

/**
 * Metadata for the "Page not found" page.
 */
export const metadata: Metadata = {
  title:
    "Page not found | FTM2J Terminal | Inclusive Development International",
};

/**
 * Shown for any address the site has no page for, including a company id that
 * was never prerendered (`dynamicParams = false`). Points back to search, since
 * a stale company link is the likeliest way to land here.
 */
export default function NotFound() {
  return (
    <StandardPageLayout narrow>
      <Article id="not-found">
        <Article.Header accentBar>
          <Article.Header.Eyebrow>404</Article.Header.Eyebrow>
          <Article.Header.Title>Page not found</Article.Header.Title>
          <Article.Header.Lead>
            There is no page at this address. If you followed a link to a
            company, it may no longer be in FTM2J.
          </Article.Header.Lead>
        </Article.Header>
        <Article.Body>
          <Article.Body.Section id="next-steps">
            <Article.Body.Section.Paragraph>
              Go to the{" "}
              <Article.Body.Link href="/">home page</Article.Body.Link> to
              search for a company, or read{" "}
              <Article.Body.Link href="/about">About</Article.Body.Link> to
              learn how FTM2J works.
            </Article.Body.Section.Paragraph>
          </Article.Body.Section>
        </Article.Body>
      </Article>
    </StandardPageLayout>
  );
}
