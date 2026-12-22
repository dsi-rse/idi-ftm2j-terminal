import { CircleAlertIcon, DownloadIcon } from "lucide-react";
import Link from "next/link";
import { ComponentPropsWithoutRef, PropsWithChildren } from "react";

import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

/**
 * The gold left edge shared by the article's boxed parts -- the callout and the
 * bulk-download card. One constant so the two cannot drift apart again: solid
 * gold read too strong, none read flat, and 70% was picked side by side (#63).
 */
const BOX_ACCENT_EDGE = "border-l-2 border-l-primary/70";

/**
 * The root of the {@link Article} compound component.
 * Articles are self-contained, independent pieces of content and render as `article` tags.
 */
function ArticleRoot({
  id,
  children,
  className,
}: PropsWithChildren<ComponentPropsWithoutRef<"article">>) {
  // `w-full min-w-0`: the page column centres its children, which makes a
  // child as wide as its widest content. Methodology's table is at least
  // 672px, so without these the article grew past a phone's width and the
  // page clipped its text, instead of the table scrolling sideways.
  return (
    <article
      id={id}
      className={cn("flex flex-col gap-8 w-full min-w-0", className)}
    >
      {children}
    </article>
  );
}

type ArticleHeaderRootProps = ComponentPropsWithoutRef<"header"> & {
  /** Draw a thin gold rule in the left gutter, beside the header. */
  accentBar?: boolean;
};

/**
 * The root of the article header compound component.
 * Contains the article title, eyebrow, and/or lead. Renders as a `header` tag,
 * with the option to add a gold accent bar in the left gutter.
 *
 * The bar is 3px at 80% gold. It was 6px solid, the loudest thing on the page;
 * with none at all the page read flat (#63).
 */
function ArticleHeaderRoot({
  children,
  accentBar = false,
  className,
}: PropsWithChildren<ArticleHeaderRootProps>) {
  return (
    <header
      className={cn(
        "flex flex-col gap-2",
        accentBar && "relative w-full",
        className,
      )}
    >
      {accentBar && (
        <div
          aria-hidden
          className={cn(
            "absolute inset-y-0 -left-8 md:-left-10 w-0.75 bg-primary/80 rounded-full",
          )}
        />
      )}
      {children}
    </header>
  );
}
ArticleHeaderRoot.displayName = "Article.Header";

/**
 * The secondary article heading.
 * Smaller and less emphasized than the title. Renders as a `p` tag.
 */
function ArticleHeaderEyebrow({ children }: PropsWithChildren) {
  return (
    <p className="type-label text-primary text-center md:text-left">
      {children}
    </p>
  );
}
ArticleHeaderEyebrow.displayName = "Article.Header.Eyebrow";

/**
 * The primary article heading. Large and emphasized.
 * Renders as an `h1` element.
 */
function ArticleHeaderTitle({ children }: PropsWithChildren) {
  return (
    <h1
      className={cn(
        // `text-balance` evens the lines of a wrapped title, so a phone shows
        // "power through / public records." rather than stranding the last word.
        "type-display tracking-tight text-3xl text-center md:text-5xl md:text-left m-0 leading-none text-balance",
      )}
    >
      {children}
    </h1>
  );
}
ArticleHeaderTitle.displayName = "Article.Header.Title";

/**
 * A one-to-two-sentence hook for the article.
 * Renders as a `p` element.
 */
function ArticleHeaderLead({ children }: PropsWithChildren) {
  return (
    <p className="type-body text-justified md:text-left">
      {children}
    </p>
  );
}
ArticleHeaderLead.displayName = "Article.Header.Lead";

type ArticleYouTubeEmbedProps = {
  videoId: string;
  title?: string;
};

/**
 * An embedded YouTube video within an article.
 * Sits as a direct child of `Article`, between the header and body,
 * and renders responsively at a 16:9 aspect ratio.
 */
function ArticleYouTubeEmbed({
  videoId,
  title = "Embedded video",
}: ArticleYouTubeEmbedProps) {
  return (
    <div className="w-full aspect-video overflow-hidden rounded-card border border-muted/25 bg-overlay">
      <iframe
        src={`https://www.youtube.com/embed/${videoId}`}
        title={title}
        className="w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    </div>
  );
}
ArticleYouTubeEmbed.displayName = "Article.YouTubeEmbed";

type ArticleBulkDownloadProps = {
  label: string;
  title: string;
  description: string;
  size: string;
  updated: string;
  format: string;
  href: string;
};

/**
 * A prominent bulk-download CTA card for the top of a downloads article.
 * Sits as a direct child of `Article` between the header and body.
 */
function ArticleBulkDownload({
  label,
  title,
  description,
  size,
  updated,
  format,
  href,
}: ArticleBulkDownloadProps) {
  return (
    <div
      className={cn(
        "flex flex-col md:flex-row md:items-center gap-6 border border-muted/25 rounded-card p-6 bg-overlay",
        BOX_ACCENT_EDGE,
      )}
    >
      <div className="flex-1 space-y-2">
        <p className="type-label text-primary">{label}</p>
        <h2 className="type-display text-xl md:text-2xl">{title}</h2>
        <p className="type-body">{description}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 type-caption">
          <span>{format}</span>
          <span aria-hidden>·</span>
          <span>{size}</span>
          <span aria-hidden>·</span>
          <span>Updated {updated}</span>
        </div>
      </div>
      <a
        href={href}
        className="inline-flex items-center justify-center gap-2 rounded-control border border-primary/60 bg-primary/10 px-5 py-3 type-caption text-foreground hover:bg-primary/20 hover:border-primary transition-colors self-start md:self-center"
      >
        <DownloadIcon className="size-4 text-primary" />
        Download {format}
      </a>
    </div>
  );
}
ArticleBulkDownload.displayName = "Article.BulkDownload";

/**
 * The article body. Contains heterogeneous content. Renders as a `div` tag.
 * When `divided` is true, thin rules are drawn above every child so sections
 * are visually separated.
 */
function ArticleBody({
  divided = false,
  children,
}: PropsWithChildren<{ divided?: boolean }>) {
  const spacingClasses = divided
    ? "border-t border-muted/25 divide-y divide-muted/25 [&>*]:pt-4 [&>*]:pb-8"
    : "space-y-8";
  return (
    <div
      className={`w-full ${spacingClasses} after:block after:content-[''] after:clear-both`}
    >
      {children}
    </div>
  );
}
ArticleBody.displayName = "Article.Body";

/**
 * The root of the article section compound component.
 * Contains the section title and heterogeneous content. Renders as a `section` tag.
 * An `id` makes the section a link target (`/about#cite`).
 */
function ArticleSectionRoot({
  id,
  children,
}: PropsWithChildren<{ id?: string }>) {
  return (
    <section id={id} className={cn("space-y-4 scroll-mt-6")}>
      {children}
    </section>
  );
}
ArticleSectionRoot.displayName = "Article.Body.Section";

/**
 * An article section title. Renders as an `h2` tag (secondary to the article title).
 * When `number` is provided, it is rendered in the accent color before the title text.
 */
function ArticleSectionTitle({
  number,
  children,
}: PropsWithChildren<{ number?: string }>) {
  return (
    <h2 className={cn("type-display text-xl md:text-2xl")}>
      {number && (
        <span className="type-label text-primary mr-2 align-middle">
          {number}
        </span>
      )}
      {children}
    </h2>
  );
}
ArticleSectionTitle.displayName = "Article.Body.Section.Title";

/**
 * A heading within an article section, one level below the section title.
 * Renders as an `h3` tag, one size below the section title. An `id` makes it a
 * link target.
 */
function ArticleSectionSubtitle({
  id,
  children,
}: PropsWithChildren<{ id?: string }>) {
  return (
    <h3
      id={id}
      className={cn("type-display text-lg md:text-xl pt-4 scroll-mt-6")}
    >
      {children}
    </h3>
  );
}
ArticleSectionSubtitle.displayName = "Article.Body.Section.Subtitle";

/**
 * A titled run of paragraphs inside a subsection, one level below
 * {@link ArticleSectionSubtitle}: the title sits on its own line as an `h4`,
 * one size below the subtitle, semibold and in the foreground color, 4px above
 * its first paragraph. It is not a link target and stays out of a page's
 * contents rail; it only breaks a long subsection into scannable parts.
 */
function ArticleSectionTopic({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  return (
    <div className={cn("space-y-1 pt-1")}>
      {/* No m-0 here or on any child of a space-y-* parent: Tailwind's space-y
          sets the gap as the child's margin at zero specificity, so a margin
          utility on the child silently cancels it. Preflight already zeroes
          heading margins. */}
      <h4 className={cn("type-display text-base md:text-lg text-foreground")}>
        {title}
      </h4>
      <div className={cn("space-y-4")}>{children}</div>
    </div>
  );
}
ArticleSectionTopic.displayName = "Article.Body.Section.Topic";

/**
 * A stack of parallel cards within an article section, such as one per
 * dataset, 16px apart like the cards on the company page.
 */
function ArticleCardGrid({ children }: PropsWithChildren) {
  return <div className={cn("flex flex-col gap-4")}>{children}</div>;
}
ArticleCardGrid.displayName = "Article.Body.Section.CardGrid";

/**
 * One card in an {@link ArticleCardGrid}, drawn to look like the company
 * page's section cards (`blocks/section-card.tsx`): full width, the same
 * border, faint fill, 16px padding, and title type, so a reader who meets it
 * here recognises it there. The styles are copied rather than shared, since
 * one block may not import another; change both together.
 *
 * Pass `id` to make the card a link target, such as a contents-rail entry.
 *
 * Unlike the real card it has no expand or info button and no hover state,
 * so it reads as an illustration, not a control. Its labelled items sit in
 * three columns from `xl` up, so the same item lines up across a stack of
 * cards; below that the article column is too narrow, and they stack.
 * Renders as a `div` holding an `h4` and a `dl`; fill it with
 * `Article.Body.Section.CardItem`.
 */
function ArticleCard({
  id,
  title,
  children,
}: PropsWithChildren<{ id?: string; title: string }>) {
  return (
    <div
      id={id}
      className={cn(
        "w-full rounded-card border border-muted/25 bg-overlay/40 p-4 scroll-mt-6",
      )}
    >
      <h4 className={cn("type-display text-lg md:text-xl mb-4")}>{title}</h4>
      <dl className={cn("grid grid-cols-1 gap-4 xl:grid-cols-3")}>
        {children}
      </dl>
    </div>
  );
}
ArticleCard.displayName = "Article.Body.Section.Card";

/**
 * One labelled item in an {@link ArticleCard}: a gold uppercase label over a
 * short passage, 4px apart (a label over its value). The gold is the eyebrow's,
 * the page's one small accent outside the callouts.
 */
function ArticleCardItem({
  label,
  children,
}: PropsWithChildren<{ label: string }>) {
  return (
    <div className={cn("flex flex-col gap-1")}>
      <dt className={cn("type-label text-primary")}>{label}</dt>
      <dd className={cn("type-body")}>{children}</dd>
    </div>
  );
}
ArticleCardItem.displayName = "Article.Body.Section.CardItem";

/**
 * A small reference table inside an article section, for facts that compare
 * across a few rows, such as what each identifier is and where it is used.
 * It wears the {@link ArticleCard} box and the card items' gold labels as
 * column headings, so it reads as part of the same page, and its cells use
 * the card items' prose type rather than the data tables' figure type.
 *
 * The rules, padding, and fixed layout are copied from `components/table.tsx`
 * rather than built on it: that `Table` is a client component, and a server
 * component cannot reach its parts (`Table.Head` arrives undefined). It also
 * drops the row hover, which would suggest a row can be clicked. Columns share
 * the width unless a column passes a width class; below `min-w-2xl` the box
 * scrolls sideways rather than squeezing the prose into single words.
 * `layout="auto"` lets a column shrink to its content instead: give it
 * `w-px whitespace-nowrap` and it is exactly as wide as its widest cell.
 * Fill it with `Article.Body.Section.TableRow`.
 */
function ArticleTable({
  columns,
  layout = "fixed",
  children,
}: PropsWithChildren<{
  columns: { label: string; className?: string }[];
  /** `fixed` (the default) shares the width by column classes; `auto` lets columns fit their content. */
  layout?: "fixed" | "auto";
}>) {
  return (
    <div
      className={cn(
        "w-full overflow-x-auto rounded-card border border-muted/25 bg-overlay/40 px-2 py-1",
      )}
    >
      <table
        className={cn(
          "w-full min-w-2xl border-collapse",
          layout === "fixed" ? "table-fixed" : "table-auto",
        )}
      >
        <thead className={cn("border-b border-muted/25")}>
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cn(
                  "px-3 py-2 first:pl-2 last:pr-2 text-left align-bottom type-label text-primary",
                  column.className,
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cn("divide-y divide-muted/15")}>{children}</tbody>
      </table>
    </div>
  );
}
ArticleTable.displayName = "Article.Body.Section.Table";

/** One row of an {@link ArticleTable}; fill it with `TableCell`s. */
function ArticleTableRow({ children }: PropsWithChildren) {
  return <tr>{children}</tr>;
}
ArticleTableRow.displayName = "Article.Body.Section.TableRow";

/**
 * One cell of an {@link ArticleTableRow}. Muted like prose but at the data's
 * 14px, not prose's 16px: a table is scanned across, and wider text would
 * crowd its columns on a phone.
 */
function ArticleTableCell({ children }: PropsWithChildren) {
  return (
    <td
      className={cn(
        "px-3 py-3 first:pl-2 last:pr-2 break-words align-top type-body text-value",
      )}
    >
      {children}
    </td>
  );
}
ArticleTableCell.displayName = "Article.Body.Section.TableCell";

/**
 * A bulleted list within an article section, set in the paragraph's type.
 * Renders as a `ul` tag; fill it with `Article.Body.Section.ListItem`.
 */
function ArticleSectionList({ children }: PropsWithChildren) {
  return (
    <ul
      className={cn(
        "type-body list-disc pl-5 space-y-1 marker:text-primary",
      )}
    >
      {children}
    </ul>
  );
}
ArticleSectionList.displayName = "Article.Body.Section.List";

/** One item of an {@link ArticleSectionList}. Renders as an `li` tag. */
function ArticleSectionListItem({ children }: PropsWithChildren) {
  return <li className={cn("pl-1")}>{children}</li>;
}
ArticleSectionListItem.displayName = "Article.Body.Section.ListItem";

/**
 * A text to copy, such as a suggested citation, set off in the callout's box:
 * the same border, gold edge, padding and type, but no icon, since it is
 * something to use, not a warning. Renders as a `blockquote` tag, with a
 * button that copies the text. Takes a plain string, so what is copied is
 * exactly what is shown.
 */
function ArticleSectionCitation({ children }: { children: string }) {
  return (
    <blockquote
      className={cn(
        "flex items-start gap-4 rounded-card border border-muted/25 p-4",
        "type-body text-justified md:text-left",
        BOX_ACCENT_EDGE,
      )}
    >
      <p className={cn("flex-1")}>{children}</p>
      <CopyButton text={children} label="citation" className={cn("mt-0.5")} />
    </blockquote>
  );
}
ArticleSectionCitation.displayName = "Article.Body.Section.Citation";

type ArticleLinkProps = PropsWithChildren<{ href: string }>;

/**
 * An inline link within article prose. A path (`/downloads`) goes through
 * Next's client-side `Link`; a full URL opens in a new tab, since it leaves
 * the site.
 */
function ArticleLink({ href, children }: ArticleLinkProps) {
  const className = cn(
    "text-foreground underline decoration-primary/60 underline-offset-2",
    "hover:text-primary hover:decoration-primary transition-colors",
  );
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {children}
    </a>
  );
}
ArticleLink.displayName = "Article.Body.Link";

/**
 * The name of something on screen (a section, a tab, a button) inside article
 * prose, or a run-in title opening a paragraph ("Subsidiaries. This section…"),
 * set in the semibold weight and the foreground color so it can be spotted.
 * Renders as a `strong` tag.
 */
function ArticleTerm({ children }: PropsWithChildren) {
  return (
    <strong className={cn("font-semibold text-foreground")}>{children}</strong>
  );
}
ArticleTerm.displayName = "Article.Body.Term";

/**
 * A paragraph within an article section. Renders as a `p` tag.
 */
function ArticleSectionParagraph({ children }: PropsWithChildren) {
  return (
    <p className="type-body text-justified md:text-left">
      {children}
    </p>
  );
}
ArticleSectionParagraph.displayName = "Article.Body.Section.Paragraph";

/**
 * A callout within an article.
 * Renders as a `div` with an accented left border and warning icon.
 */
function ArticleCallout({ children }: PropsWithChildren) {
  return (
    <div
      className={cn(
        "flex flex-row items-start gap-2 rounded-card border-1 border-muted/25 p-4",
        BOX_ACCENT_EDGE,
      )}
    >
      {/* The icon sits in a box one line of the text tall (`h-lh`, in the
          text's own type), so it centres on the first line rather than
          hanging from the top of the line box. */}
      <span
        aria-hidden
        className={cn(
          "flex h-lh shrink-0 items-center type-body",
        )}
      >
        <CircleAlertIcon className={cn("size-4 text-primary")} />
      </span>
      <p className="type-body text-justified md:text-left">
        {children}
      </p>
    </div>
  );
}
ArticleCallout.displayName = "Article.Body.Callout";

type ArticleQAProps = {
  question: string;
};

/**
 * A stylistic question-and-answer pair within an article body.
 * The question renders as an `h3` and the answer as a paragraph,
 * both at a size larger than the standard section paragraph.
 */
function ArticleQA({ question, children }: PropsWithChildren<ArticleQAProps>) {
  return (
    <div className="space-y-3">
      <h3 className="type-display text-lg md:text-xl">
        <span className="text-primary mr-2">Q.</span>
        {question}
      </h3>
      <p className="type-body md:text-lg text-justified md:text-left">
        {children}
      </p>
    </div>
  );
}
ArticleQA.displayName = "Article.Body.QA";

/**
 * A container that renders its children as a divided vertical list.
 * Used for grouping `Article.Body.Dataset` rows and similar list-like content.
 */
function ArticleDatasetList({ children }: PropsWithChildren) {
  return (
    <div className="border-y border-muted/25 divide-y divide-muted/25">
      {children}
    </div>
  );
}
ArticleDatasetList.displayName = "Article.Body.DatasetList";

type ArticleDatasetFormat = {
  label: string;
  href: string;
};

type ArticleDatasetProps = {
  name: string;
  description: string;
  size: string;
  rows?: string;
  updated: string;
  formats: ArticleDatasetFormat[];
};

/**
 * A row in a dataset download list.
 * Displays the dataset name, description, metadata, and one
 * outlined button per available download format.
 */
function ArticleDataset({
  name,
  description,
  size,
  rows,
  updated,
  formats,
}: ArticleDatasetProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 py-5">
      <div className="flex-1 space-y-1">
        <h3 className="type-display text-base md:text-lg">{name}</h3>
        <p className="type-body">{description}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 type-caption">
          <span>{size}</span>
          {rows && (
            <>
              <span aria-hidden>·</span>
              <span>{rows} rows</span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>Updated {updated}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 md:pt-1">
        {formats.map((f) => (
          <a
            key={f.label}
            href={f.href}
            className="inline-flex items-center rounded-control border border-muted/40 px-3 py-1.5 type-caption text-foreground hover:border-primary hover:text-primary transition-colors"
          >
            {f.label}
          </a>
        ))}
      </div>
    </div>
  );
}
ArticleDataset.displayName = "Article.Body.Dataset";

type ArticleBlockQuoteProps = {
  quote: {
    text: string;
    author: {
      name: string;
      affiliation: string;
    };
  };
};

/**
 * A block quote within an article.
 */
function ArticleBlockQuote({ quote }: ArticleBlockQuoteProps) {
  return (
    <figure
      className={cn(
        "md:float-right md:w-2/5 md:ml-8 md:mt-2 md:mb-4 mb-6 flex flex-col gap-4 border border-muted/25 rounded-card p-6 bg-overlay",
      )}
    >
      <div
        aria-hidden
        className="type-display tracking-tight text-primary text-5xl leading-none"
      >
        &ldquo;
      </div>
      <blockquote className="type-display font-normal text-lg leading-snug">
        {quote.text}
      </blockquote>
      <figcaption className="flex flex-col gap-1 mt-2">
        <span className="type-body text-foreground font-semibold leading-normal">
          {quote.author.name}
        </span>
        <span className="type-caption">{quote.author.affiliation}</span>
      </figcaption>
    </figure>
  );
}
ArticleBlockQuote.displayName = "Article.Body.BlockQuote";

/**
 * A responsive compound component for articles.
 *
 * Capable of rendering a header with an eyebrow, title, and lead,
 * as well as one or more titled sections with paragraphs, callouts,
 * and other content.
 */
export const Article = Object.assign(ArticleRoot, {
  Header: Object.assign(ArticleHeaderRoot, {
    Title: ArticleHeaderTitle,
    Eyebrow: ArticleHeaderEyebrow,
    Lead: ArticleHeaderLead,
  }),
  YouTubeEmbed: ArticleYouTubeEmbed,
  BulkDownload: ArticleBulkDownload,
  Body: Object.assign(ArticleBody, {
    BlockQuote: ArticleBlockQuote,
    Callout: ArticleCallout,
    QA: ArticleQA,
    Dataset: ArticleDataset,
    DatasetList: ArticleDatasetList,
    Link: ArticleLink,
    Term: ArticleTerm,
    Section: Object.assign(ArticleSectionRoot, {
      Title: ArticleSectionTitle,
      Subtitle: ArticleSectionSubtitle,
      Topic: ArticleSectionTopic,
      CardGrid: ArticleCardGrid,
      Card: ArticleCard,
      CardItem: ArticleCardItem,
      Table: ArticleTable,
      TableRow: ArticleTableRow,
      TableCell: ArticleTableCell,
      Paragraph: ArticleSectionParagraph,
      Callout: ArticleCallout,
      List: ArticleSectionList,
      ListItem: ArticleSectionListItem,
      Citation: ArticleSectionCitation,
    }),
  }),
});
