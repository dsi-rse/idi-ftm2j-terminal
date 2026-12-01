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
- **Search:** `pagefind` (static full-text index)
- **Visualization:** `visx`, `three`, `three-globe`, `motion`

There is no server runtime, no request-time data fetching, no forms library,
and no test framework yet.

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

Only hooks that are genuinely sitewide belong here (currently just
[use-site-search.ts](../web/src/hooks/use-site-search.ts)). A hook does not
graduate to this folder until a second caller from another layer needs it.
Domain-specific hooks live inside their domain.

### [lib/](../web/src/lib/)

Sitewide utilities and thin wrappers over external libraries.
[cn()](../web/src/lib/utils.ts) (clsx + tailwind-merge) and formatters live
here.

### [types/](../web/src/types/)

Ambient `.d.ts` files (e.g., [pagefind.d.ts](../web/src/types/pagefind.d.ts))
and shared TypeScript interfaces used across more than one layer.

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
[app/globals.css](../web/src/app/globals.css) — the `--ftm2j-gray-*`,
`--ftm2j-gold-*`, `--ftm2j-teal-*` and `--ftm2j-ink-*` scales plus semantic
tokens (`--background`, `--foreground`, `--primary`, `--muted`, `--overlay`,
…). Preference order:

1. Semantic token (`bg-primary`, `text-muted`)
2. Palette token (`bg-[--ftm2j-gold-500]`)
3. Raw hex — avoid; only allowed in `globals.css` where the tokens are defined.

**Brand.** The palette is anchored on Inclusive Development International's
colors: teal `#009c90` (`teal-600`), forest `#005151` (`teal-900`) and gold
`#f7b600` (`gold-500`). Light mode accents in teal, one step darker
(`teal-700`) so that it clears 4.5:1 against white as text and under white
text; IDI teal itself is the hover. Dark mode accents in gold
only, and takes its teal from the ground instead: the `ink` neutrals are grays
pulled toward the forest hue. Saturated teal text on a dark page reads as a
second accent competing with the gold, so it is not used there. The one
saturated teal surface is `surface-brand`, the forest band the footer sits on.
It is the same in both themes and re-points the semantic tokens for its
subtree, so components inside it keep naming `text-muted` and `text-primary`.

**Composition.** All class strings go through
[cn()](../web/src/lib/utils.ts). Never concatenate class strings by hand.

**Typography.** Two families with separate jobs. DM Sans sets all text, in
two weights: regular and semibold. Datatype, a monospace, sets figures only: a
number or a ticker standing on its own. Anything with words in it stays in the
sans, including a date inside a sentence. Datatype draws its letters and
digits in one weight, so a weight class does nothing on a figure. Hierarchy
comes from size, weight and color, never from a third typeface or italics, and
the only heavier weight is the role that owns it: the headline numbers. The
one exception to the two families is the wordmark, set in Bebas Neue, the
display face of the other IDI sites. It is a logo, not a text style, and Bebas
goes nowhere else. The roles are named `@utility` classes in `globals.css`,
and a component names the role rather than spelling out its properties:

| Utility | Role |
| --- | --- |
| `type-label` | the one uppercase, letter-spaced voice, for text that names the thing beside it: cell and stat labels, table headers, kickers, eyebrows. Never content (a value, a sentence) or a control (a tab, a button, a link) |
| `type-caption` | the muted line: subtitles, citations, empty states, the line under a value or name, and the text of a control; the data's size, told apart by color alone |
| `type-value` | a datum: cell values, table cells, identifiers, inputs |
| `type-figure` | a number or a ticker on its own, in the mono: table figures, identifiers, counts; added alongside another role (`type-value type-figure`) |
| `type-stat` | a headline number, in the mono and emboldened with a stroke; size set at the call site |
| `type-display` | names and headings, semibold; size set at the call site |
| `type-wordmark` | the FTM2J wordmark, in Bebas Neue |
| `type-body` | prose |
| `type-chip` | ticker badge, in the mono |

A call site may override one property (`type-label text-primary`); Tailwind
orders multi-property utilities before single-property ones, so the override
wins. Two sizes sit below `text-sm`, both tokens and never arbitrary values:
`text-value` (13px) for data and captions, and `text-micro` (12px, the floor)
for uppercase labels and chips only. From `text-sm` up the scale is Tailwind's
own. `font-mono` and `font-sans` never appear in a component: the mono is
reached only through `type-figure`, `type-stat` and `type-chip`. The tree branch and the
subsidiary-match arrow are SVG icons, not characters.

**Spacing.** On the company page, boxes use one step, 16px (`p-4`, `gap-4`):
a card's padding, a tile's padding, the gap between cards, and the space on
each side of a rule. A box that bleeds to its card's edge uses the same
number as a negative margin (`-mx-4`), so the two must change together.

A card's title, search box, table rules and source line share the card's
content edge. Rows that highlight on hover, in a table or the tree, keep 8px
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

- Filenames: kebab-case (`search-input.tsx`, `use-site-search.ts`,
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
  selects and orders the pages to prerender, and each page reads only its own
  `detail/<shard>/<permId>.json`. The access layer lives in
  [domains/companies/dataset.ts](../web/src/domains/companies/dataset.ts).
- There is no server runtime. If you need request-time data, the answer is
  probably "generate more static params" or "move it client-side."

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
- Add request-time fetching — the site is static.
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
