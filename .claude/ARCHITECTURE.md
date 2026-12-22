# Architecture

This document captures the architectural conventions used in `web/src/`. It
describes what exists today and codifies the rules that keep the code shape
consistent as it grows. When a rule and the code disagree, the rule is the
target — bring the code back rather than the doc.

Read this before adding a new folder, a new hook, or your first component.

## Stack snapshot

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Rendering:** Static export via `@opennextjs/cloudflare`. Every route is
  build-time static.
- **UI primitives:** `@base-ui/react` (headless)
- **Styling:** Tailwind CSS v4, `clsx` + `tailwind-merge` via `cn()`
- **State:** Zustand (persisted to IndexedDB via `idb-keyval`)
- **Theming:** `next-themes` (class-based `.dark`)
- **Search:** a name index the build writes as static JSON
  ([write-search-index.ts](../web/scripts/write-search-index.ts)), searched in
  the browser by [company-search.ts](../web/src/lib/company-search.ts)
- **Visualization:** `visx`, `three`, `three-globe`, `motion`

There is no server runtime, no request-time data fetching, no forms library,
and no test framework yet. The browser does fetch files the build wrote (see
"Large per-company lists" below), but those are static files too.

## Layer map

Imports flow strictly downward. Anything higher in the list may import from
anything lower; the reverse is forbidden.

```
  app/          Next.js routes                — thin, static-first
  views/        Page-level composers
  layouts/      Site-wide page shells
  domains/*     Domain bundles (blocks, hooks, stores, types)
  blocks/       Reusable page sections
  components/   Atomic UI primitives (wrap Base UI)
  hooks/        Truly sitewide hooks
  lib/          Sitewide utilities + external-library wrappers
  types/        Sitewide types (ambient .d.ts + shared interfaces)
```

Peer-lateral imports are forbidden inside `components/`, inside `blocks/`, and
across sibling domains. Those three constraints are the load-bearing rules of
the whole system.

## Folder rules

### [components/](../web/src/components/)

Atomic UI primitives. Each file wraps one thing — usually a `@base-ui/react`
primitive — and applies site styling via `cn()`.

- May import: `lib/`, `types/`, external libraries (`@base-ui/react`,
  `lucide-react`).
- Must NOT import: other components, blocks, domains, views, hooks.
- No barrel `index.ts` — import each component by file.

### [blocks/](../web/src/blocks/)

Reusable, domain-agnostic page sections. A block composes several components
plus its own layout/chrome; it never knows about a specific domain.

- May import: `components/`, `lib/`, `types/`, `hooks/` (sitewide only).
- Must NOT import: other blocks, domains, views.
- Barrel `index.ts` — re-exports the public API.

### [domains/&lt;name&gt;/](../web/src/domains/)

Self-contained bundles of everything specific to one business entity. Current
shape (see [domains/companies/](../web/src/domains/companies/)):

```
domains/companies/
  blocks/      domain-specific sections (compose components + top-level blocks)
  hooks/       domain-specific hooks
  stores/      Zustand stores
  types.ts     domain types
  mock-sections.ts / other domain-owned data helpers
```

- A domain may import: `components/`, top-level `blocks/`, `lib/`, `types/`,
  top-level `hooks/`, `layouts/`.
- A domain must NOT import from another domain. Cross-domain composition
  happens one layer up, in `views/` or `app/`.

### [views/](../web/src/views/)

Page-level composers. Wire domain output + blocks + layouts into a full
screen. Views hold layout composition, not business logic.

- May import: everything below (blocks, components, domains, layouts, hooks,
  lib, types).

### [layouts/](../web/src/layouts/)

Site-wide page shells (e.g., `StandardPageLayout`). Provide the outer chrome
that most pages share.

- May import: blocks, components, lib, types.

### [hooks/](../web/src/hooks/)

Only hooks that are genuinely sitewide belong here (currently
[use-company-search.ts](../web/src/hooks/use-company-search.ts) and
[use-build-date.ts](../web/src/hooks/use-build-date.ts)). A hook does not
graduate to this folder until a second caller from another layer needs it.
Domain-specific hooks live inside their domain.

### [lib/](../web/src/lib/)

Sitewide utilities and thin wrappers over external libraries.
[cn()](../web/src/lib/utils.ts) (clsx + tailwind-merge) and formatters live
here.

### [types/](../web/src/types/)

Ambient `.d.ts` files and shared TypeScript interfaces used across more than one layer.

### [scripts/](../web/scripts/)

Build scripts run with `tsx` (e.g. `export-snapshot.ts`, the bulk download
export). They sit outside the layer map: a script may import from `src/`,
and nothing in `src/` imports from `scripts/`.

### Tests

`<file>.test.ts` beside the file it tests, on Node's built-in runner:
`pnpm test`. CI runs them before the bulk export.

## Key patterns

### Compound components

Every non-trivial component in `components/` and `blocks/` exposes its parts
as static properties on the root, attached with `Object.assign`. Each part sets
`displayName` so DevTools shows the compound name.

```tsx
function TableRoot(props: TableRootProps) { /* ... */ }
TableRoot.displayName = "Table.Root";

function TableHead(props: TableHeadProps) { /* ... */ }
TableHead.displayName = "Table.Head";

export const Table = Object.assign(TableRoot, {
  Root: TableRoot,
  Head: TableHead,
  // ...
});
```

Callers compose with dot-access:

```tsx
<Table>
  <Table.Head>{/* ... */}</Table.Head>
  <Table.Body>{/* ... */}</Table.Body>
</Table>
```

Reference implementations: [table.tsx](../web/src/components/table.tsx),
[drawer.tsx](../web/src/components/drawer.tsx),
[modal.tsx](../web/src/components/modal.tsx),
[tabs.tsx](../web/src/components/tabs.tsx),
[tooltip.tsx](../web/src/components/tooltip.tsx).

### Controlled import flow

The layer map is a hard rule, not a suggestion. Concretely:

- A file in `components/` must not import from another file in `components/`.
- A file in `blocks/` must not import from another file in `blocks/`.
- A file in `domains/a/` must not import from `domains/b/`.

Layer violations are the leading indicator that a layer is drifting into
another. If two components need shared logic, that logic belongs one layer
down (`lib/`, `hooks/`, `types/`) — not sideways.

## Additional patterns

### App routes are thin orchestrators

Files under `web/src/app/` own Next-specific concerns only: `metadata`,
`generateStaticParams`, `dynamic` / `dynamicParams` config, and build-time data
loading. They then compose views, layouts, and (where needed) domain blocks.
No presentational logic lives in a route file.

Reference: [companies/[id]/page.tsx](../web/src/app/companies/[id]/page.tsx).
App routes are the one layer allowed to reach directly into a domain when a
view would be pure overhead; keep the file thin either way.

### Colocation over centralization

Anything specific to one domain lives inside that domain. Top-level `hooks/`,
`types/`, and `lib/` are reserved for artifacts that are genuinely shared
across layers or domains.

A new hook starts inside its domain
([domains/companies/hooks/](../web/src/domains/companies/hooks/)). Promote it
to top-level `hooks/` only when a caller from another layer actually appears.
Same rule for types and helpers.

### Design tokens + Base UI as the primitive layer

**Tokens.** All colors flow through CSS variables declared in
[app/globals.css](../web/src/app/globals.css) — the `--ftm2j-gray-*` and
`--ftm2j-gold-*` scales plus semantic tokens (`--background`, `--foreground`,
`--primary`, `--muted`, `--overlay`, …). Preference order:

1. Semantic token (`bg-primary`, `text-muted`)
2. Palette token (`bg-[--ftm2j-gold-500]`)
3. Raw hex — avoid; only allowed in `globals.css` where the tokens are defined.

**Composition.** All class strings go through
[cn()](../web/src/lib/utils.ts). Never concatenate class strings by hand.

**Typography.** Two families with separate jobs. DM Sans sets all text, in
two weights: regular and semibold. Datatype, a monospace, sets figures only: a
number or a ticker standing on its own. Anything with words in it stays in the
sans, including a date inside a sentence. Datatype draws its letters and
digits in one weight, so a weight class does nothing on a figure. Hierarchy
comes from size, weight and color, never from a third typeface or italics, and
the only heavier weights are the two roles that own them: the wordmark and
the headline numbers. The roles are named `@utility` classes in `globals.css`,
and a component names the role rather than spelling out its properties:

| Utility | Role |
| --- | --- |
| `type-label` | the one uppercase, letter-spaced voice, for text that names the thing beside it: cell and stat labels, table headers, kickers, eyebrows. Never content (a value, a sentence) or a control (a tab, a button, a link) |
| `type-caption` | the muted line: subtitles, citations, empty states, the line under a value or name, and the text of a control; the data's size, told apart by color alone |
| `type-value` | a datum: cell values, table cells, identifiers, inputs |
| `type-figure` | a number or a ticker on its own, in the mono: table figures, identifiers, counts; added alongside another role (`type-value type-figure`) |
| `type-stat` | a headline number, in the mono and emboldened with a stroke; size set at the call site |
| `type-display` | names and headings, semibold; size set at the call site |
| `type-wordmark` | the FTM2J wordmark, bold |
| `type-body` | prose: running text that is read, not scanned (article paragraphs, card passages, callouts, explanatory empty states), at 16px on every screen. Popover explainers set their body at the same 16px. Not a one-line empty state, a link list, or a table cell; those take the caption's or data's 14px. An article's own table is the exception: its cells hold prose, so they are `type-body text-value`, prose's line height at the data's size |
| `type-chip` | ticker badge, in the mono |

A call site may override one property (`type-label text-primary`); Tailwind
orders multi-property utilities before single-property ones, so the override
wins. Two sizes are site tokens, never arbitrary values: `text-value` (14px)
for data and captions, and `text-micro` (13px, the floor) for uppercase labels
and chips only. They run large because many readers are not native English
speakers. Every other size is Tailwind's own scale. `font-mono` and `font-sans` never appear in a component: the mono is
reached only through `type-figure`, `type-stat` and `type-chip`. The subsidiary branch glyph and
the subsidiary-match arrow are SVG icons, not characters.

**Spacing.** On the company page, boxes use one step, 16px (`p-4`, `gap-4`):
a card's padding, a tile's padding, the gap between cards, and the space on
each side of a rule. A box that bleeds to its card's edge uses the same
number as a negative margin (`-mx-4`), so the two must change together.

A card's title, search box, table rules and source line share the card's
content edge. Rows that highlight on hover, in a table or the subsidiaries list, keep 8px
of padding at each end (`first:pl-2 last:pr-2` on a table's outer cells), so
the highlight does not start and end at the text. Lines of text that belong
together, such as a label over its value or a name over its second
line, sit 4px apart (`gap-1`). A caption keeps the role's line height, so
`type-caption` is never paired with a `leading-*` class.

**Radii.** Corners come from three named radii in `globals.css`, stepped by
element size so a badge and a card look equally rounded: `rounded-chip` (2px —
ticker badges, inline highlights), `rounded-control` (4px — buttons, inputs,
icon buttons) and `rounded-card` (6px — section cards, boxes, popovers,
callouts). Name the role, never Tailwind's raw `rounded-sm` / `rounded-md`;
`rounded-full` stays for dots, pills and switches.

**Scrollbars.** Scrollbars are styled once, in `globals.css`, to look like a
text-mode scrollbar: a dotted track and a square block thumb. Chromium and
Safari get the full drawing through `::-webkit-scrollbar`; Firefox gets a thin
bar in the same colors. Do not set `scrollbar-width` or `scrollbar-color` on
an element. In Chromium either one switches the custom drawing off for that
element.

**Base UI.** Every interactive primitive in `components/` wraps a
`@base-ui/react` headless component. Base UI is the bottom of the stack — its
presence is why `components/` files stay small and never need `forwardRef`
manually (Base UI forwards refs internally).

### File conventions + static-first rendering

**Naming and exports:**

- Filenames: kebab-case (`search-input.tsx`, `use-company-search.ts`,
  `theme-toggle.tsx`).
- Folders: kebab-case.
- Exports: named exports only. No `export default`, except where Next requires
  it (`app/**/page.tsx`, `layout.tsx`, `not-found.tsx`, etc.).
- Component identifiers: PascalCase.
- Hooks: `use-*` filename, `useX` identifier.
- Barrel `index.ts`: yes in `blocks/` and `layouts/`; no in `components/` (each
  component is imported by file, so a stray unused component is obvious).

**Rendering:**

- Routes set `export const dynamic = "force-static"` and
  `export const dynamicParams = false`.
- Data comes from `INPUT_DATA_DIR` at build time: a light `index.ndjson`
  selects the pages to prerender, and each page reads only its own
  `detail/<shard>/<permId>.json`. The access layer lives in
  [domains/companies/dataset.ts](../web/src/domains/companies/dataset.ts).
- A page's output must depend only on the code and that page's own data, so
  an unchanged page is byte-identical from one build to the next and the
  deploy skips uploading it. Nothing that changes every build -- a timestamp,
  `Date.now()`, a `NEXT_PUBLIC_*` value set per build -- may be rendered into a
  page or inlined into a JS chunk (chunks are referenced from every page). The
  build date lives in `public/build.json` and is read in the browser through
  [useBuildDate](../web/src/hooks/use-build-date.ts). Corpus-wide values that
  shift when any company is added, such as a company's alphabetical position,
  churn every page the same way; pass the coarsest value the page needs (see
  `browsePage` in `dataset.ts`).
- There is no server runtime. If you need request-time data, the answer is
  probably "generate more static params" or "move it client-side."
- **Large per-company lists are loaded in the browser, not prerendered.** Every
  client component a page hands data to serializes that data into the page, so
  a list of thousands (a large company's holdings, up to 3.5 MB) would make the
  page itself that heavy. Instead:
  - The build writes the list as static JSON under `public/`
    ([write-holdings.ts](../web/scripts/write-holdings.ts) writes
    `public/holdings/<shard>/<permId>.json`). It is served as a plain static
    asset, without running the Worker, and must be as deterministic as a page.
  - The page prerenders a summary and a preview instead: the complete list when
    it is small (100 holdings or fewer, so most companies never fetch anything),
    otherwise the top few.
    [shareholder-preview.ts](../web/src/domains/companies/shareholder-preview.ts)
    holds that rule, and the page, the build script and the browser all use it.
  - A domain hook ([use-company-holdings.ts](../web/src/domains/companies/hooks/use-company-holdings.ts))
    preloads and fetches the file as soon as the page renders, shares one
    request between its callers, and keeps only a few companies in memory.
    Controls that need the whole list wait for it.
  - Client components take `PageCompany`, the record without the list, never
    `Company`. Its `currentShareholders?: never` makes passing the full record
    a type error. Server-only code (the page's own helpers, `expectedRows`, the
    bulk export) keeps reading the full record.

## Do / Don't

**Do**

- Put every class string through `cn()`.
- Colocate a new hook inside its domain first; graduate it later only if
  another layer needs it.
- Reach for a semantic token (`bg-primary`) before a palette value.
- Set `displayName` on every subcomponent of a compound.
- Keep app route files thin — data + metadata + composition, nothing else.

**Don't**

- Import a component from another component.
- Import a block from another block.
- Import from another domain.
- Introduce `export default` outside the Next-required files.
- Hardcode hex colors in JSX or Tailwind arbitrary values.
- Add request-time fetching — the site is static. Fetching a file the build
  wrote under `public/` is fine (see "Large per-company lists").
- Pass `Company` to a client component — pass `PageCompany`, or it ships every
  holding in the page.
- Render a per-build value (a timestamp, a per-build env var) into a page or a
  JS chunk — it re-uploads every page on every deploy.
- Move a hook to top-level `hooks/` until a second, cross-layer caller exists.

## Verification

Quick spot-checks that the codebase still matches this doc:

```bash
# No cross-domain imports. A domain referencing its OWN path alias is fine, so
# each domain is checked against everything except itself — a bare
# `grep -rn "@/domains/" web/src/domains` reports every intra-domain import as a
# false positive.
for d in web/src/domains/*/; do
  n=$(basename "$d")
  grep -rn "@/domains/" "$d" | grep -v "@/domains/$n/"
done

# No default exports outside app/
grep -rn "export default" web/src/{components,blocks,domains,views,layouts,hooks,lib,types}

# No component-to-component imports (check a few files by hand)
grep -n "from \"\\./" web/src/components/*.tsx

# No block-to-block imports
grep -n "from \"\\./" web/src/blocks/*.tsx
```

```bash
# Corners go through the radius roles, including the per-side and per-corner
# forms (`rounded-r-md`, `rounded-tl-lg`) and Tailwind's bare `rounded`.
# Should print only the comment in globals.css that names the raw classes it
# replaces.
grep -rnE "rounded(-[trblse]{1,2})?-(xs|sm|md|lg|xl|2xl|3xl)\b|[\"' \`]rounded[\"' \`]" web/src
```

```bash
# Typography goes through the role utilities, not pixel values or raw stacks.
# All three should return nothing: no pixel sizes, no family named in a
# component, and no weight but regular and semibold or any italics.
grep -rnE "text-\[[0-9.]+px\]|tracking-\[[0-9.]+em\]" web/src --include='*.tsx'
grep -rnE "\bfont-(mono|sans)\b" web/src --include='*.tsx'
grep -rnE "font-(thin|extralight|light|medium|bold|extrabold|black)\b|\bitalic\b" web/src --include='*.tsx'
```

```bash
# Captions keep the role's line height. Should return nothing.
grep -rnE "type-caption[^\"]*leading-|leading-[a-z]+[^\"]*type-caption" web/src --include='*.tsx'
```

```bash
# Scrollbars are styled only in globals.css. Should return nothing.
grep -rnE "scrollbar-(width|color)|scrollbar-(none|thin|hide)" web/src --include='*.tsx'
```

Each of the first two commands should return nothing. The last two should only
show non-block sibling imports (types, local helpers), never another
`components/` or `blocks/` file.

To sanity-check theming, run `pnpm dev` in `web/` and toggle light/dark — the
`.dark` class on `<html>` is the only switch; every color reads from a token.
