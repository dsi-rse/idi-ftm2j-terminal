import { Footer as FooterBlock } from "@/blocks";
import {
  COMMERCIAL_DEBT_TRACKER_URL,
  DEBIT_URL,
  FOLLOWING_THE_MONEY_URL,
  GITHUB_REPO_URL,
  SHAREHOLDER_TRACKER_URL,
} from "@/lib/external-links";
import { BUILD_DATE } from "@/lib/format-build-date";

const SITE_MAP_LINKS = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Methodology", href: "/methodology" },
  { label: "Downloads", href: "/downloads" },
];

const TOOL_SUITE_LINKS = [
  { label: "DeBIT", href: DEBIT_URL },
  { label: "Shareholder Tracker", href: SHAREHOLDER_TRACKER_URL },
  { label: "Commercial Debt Tracker", href: COMMERCIAL_DEBT_TRACKER_URL },
  { label: "Follow the Money Toolkit", href: FOLLOWING_THE_MONEY_URL },
];

/**
 * The footer of the FTM2J Terminal site.
 */
export function Footer() {
  return (
    <FooterBlock.Root>
      {/* Columns by the footer's width (see `Footer.Root`): four need about
          896px, so the acknowledgment paragraph keeps a readable measure. */}
      <FooterBlock.Row className="pt-16 pb-6 grid grid-cols-1 gap-12 @lg:grid-cols-2 @4xl:grid-cols-4">
        <FooterBlock.Column justify="left">
          <FooterBlock.Wordmark />
          <FooterBlock.LogoImage
            srcLight="/idi-logo-teal.webp"
            srcDark="/idi-logo-white.webp"
            alt="Inclusive Development International"
          />
          {BUILD_DATE ? <FooterBlock.LastUpdated date={BUILD_DATE} /> : null}
        </FooterBlock.Column>

        <FooterBlock.Column justify="left">
          <FooterBlock.SectionTitle>Site Map</FooterBlock.SectionTitle>
          <ul className="flex flex-col gap-2 list-none p-0 m-0">
            {SITE_MAP_LINKS.map(({ label, href }) => (
              <li key={label}>
                <FooterBlock.InternalLink href={href}>
                  {label}
                </FooterBlock.InternalLink>
              </li>
            ))}
          </ul>
        </FooterBlock.Column>

        <FooterBlock.Column justify="left">
          <FooterBlock.SectionTitle>Acknowledgments</FooterBlock.SectionTitle>
          <FooterBlock.Paragraph>
            This project was built by Inclusive Development International in
            collaboration with the Research Software Engineering team within the
            University of Chicago Data Science Institute, with financial support
            from generous benefactors.
          </FooterBlock.Paragraph>
        </FooterBlock.Column>

        <FooterBlock.Column justify="left">
          <FooterBlock.SectionTitle>IDI Tool Suite</FooterBlock.SectionTitle>
          <ul className="flex flex-col gap-2 list-none p-0 m-0">
            {TOOL_SUITE_LINKS.map(({ label, href }) => (
              <li key={label}>
                <FooterBlock.ExternalLink href={href}>
                  {label}
                </FooterBlock.ExternalLink>
              </li>
            ))}
          </ul>
        </FooterBlock.Column>
      </FooterBlock.Row>

      <FooterBlock.Row className="py-6">
        <FooterBlock.Copyright>
          The information on this site is provided for research and educational
          purposes only, is compiled from public sources, and does not
          constitute legal, financial, or investment advice. Inclusive
          Development International makes no warranty as to its accuracy or
          completeness.
        </FooterBlock.Copyright>
      </FooterBlock.Row>

      <FooterBlock.Row className="pb-6 flex flex-wrap items-center justify-center md:justify-end gap-6">
        <FooterBlock.SocialMediaRow>
          <FooterBlock.FacebookButtonLink href="https://www.facebook.com/inclusivedevelopmentinternational" />
          <FooterBlock.YouTubeButtonLink href="https://www.youtube.com/channel/UCvinYfIrsGw1anP9I1gBE6A" />
          <FooterBlock.LinkedInButtonLink href="https://www.linkedin.com/company/inclusive-development-international/" />
          <FooterBlock.InstagramButtonLink href="https://www.instagram.com/inclusivedevt/" />
          <FooterBlock.BlueskyButtonLink href="https://bsky.app/profile/inclusivedevt.bsky.social" />
          <FooterBlock.GitHubButtonLink href={GITHUB_REPO_URL} />
        </FooterBlock.SocialMediaRow>
      </FooterBlock.Row>
    </FooterBlock.Root>
  );
}
