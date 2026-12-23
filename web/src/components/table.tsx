"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import type {
  HTMLAttributes,
  PropsWithChildren,
  ReactNode,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";

import { cn } from "@/lib/utils";

type SortDirection = "asc" | "desc" | null;

type TableRootProps = HTMLAttributes<HTMLTableElement> & {
  /**
   * Classes for the sideways-scrolling box around the table. A caller that
   * scrolls the table in a box of its own turns that overflow off here
   * (`overflow-x-visible`), so a sticky header can pin to the caller's box.
   */
  containerClassName?: string;
};

/**
 * The root of the {@link Table} compound component. Renders a plain `<table>`
 * with full-width layout and small-body typography, inside a box that scrolls
 * sideways when the table is wider than its column.
 *
 * Fixed layout: column widths come from the header cells, not from whatever
 * rows are on the current page, so sorting or paging never reflows the
 * columns. Give each narrow column a width on its {@link TableHeaderCell}; the
 * columns left without one share what remains. Pass a `min-w-*` too when the
 * columns would otherwise be squeezed on a phone, since the wrapper scrolls
 * sideways instead. Figures are tabular (the `type-value` role sets it) so a
 * column of numbers lines up.
 */
function TableRoot({
  className,
  containerClassName,
  children,
  ...props
}: TableRootProps) {
  return (
    <div className={cn("w-full overflow-x-auto", containerClassName)}>
      <table
        {...props}
        className={cn(
          "w-full table-fixed type-value border-collapse",
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
}
TableRoot.displayName = "Table.Root";

type TableToolbarProps = HTMLAttributes<HTMLDivElement>;

/**
 * The optional toolbar rendered above a {@link Table}. Slot for search
 * inputs, filters, or action buttons.
 */
function TableToolbar({ className, ...props }: TableToolbarProps) {
  return (
    <div
      {...props}
      className={cn("flex items-center gap-2 pb-3", className)}
    />
  );
}
TableToolbar.displayName = "Table.Toolbar";

type TableHeadProps = HTMLAttributes<HTMLTableSectionElement> & {
  /**
   * Pin the header to the top of the nearest scrolling box. That box must be
   * the caller's, not the table's own sideways-scrolling wrapper: pass
   * `containerClassName="overflow-x-visible"` to {@link TableRoot} and wrap the
   * table in a box that scrolls.
   */
  sticky?: boolean;
};

/**
 * The `<thead>` for a {@link Table}. Applies muted uppercase styling to
 * every child {@link TableHeaderCell}.
 *
 * A sticky header draws its rule as an inset shadow on each cell instead of a
 * bottom border. In a collapsed-border table the border belongs to the table,
 * so it would stay put and scroll away from the pinned row.
 */
function TableHead({ className, sticky = false, ...props }: TableHeadProps) {
  return (
    <thead
      {...props}
      className={cn(
        sticky
          ? [
              "sticky top-0 z-10 bg-background",
              "[&_th]:inset-shadow-[0_-1px_0] [&_th]:inset-shadow-muted/25",
            ]
          : "border-b border-muted/25",
        className,
      )}
    />
  );
}
TableHead.displayName = "Table.Head";

type TableHeaderCellProps = ThHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right" | "center";
  sortable?: boolean;
  sortDirection?: SortDirection;
  onSort?: () => void;
  /**
   * Keeps a sortable column's control in place but inactive, greyed out, with
   * this text as its hover tooltip saying why (e.g. while the rows are still
   * loading). The button stays focusable, through `aria-disabled` rather than
   * `disabled`, so keyboard and screen-reader users can reach the reason too.
   */
  sortDisabledReason?: string;
};

/**
 * A `<th>` cell with uppercase muted styling. Set `sortable` and provide
 * `onSort` + `sortDirection` for interactive sorting; a caret indicator
 * appears alongside the label. `sortDisabledReason` greys the control out.
 */
function TableHeaderCell({
  className,
  align = "left",
  sortable = false,
  sortDirection = null,
  onSort,
  sortDisabledReason,
  children,
  ...props
}: TableHeaderCellProps) {
  const sortDisabled = sortDisabledReason !== undefined;
  const alignmentClass =
    align === "right"
      ? "text-right"
      : align === "center"
        ? "text-center"
        : "text-left";
  return (
    <th
      {...props}
      className={cn(
        // The outer cells keep a little padding so a row's hover highlight
        // does not start and end at its text.
        "px-3 py-2 type-label first:pl-2 last:pr-2",
        alignmentClass,
        className,
      )}
      aria-sort={
        sortable
          ? sortDirection === "asc"
            ? "ascending"
            : sortDirection === "desc"
              ? "descending"
              : "none"
          : undefined
      }
    >
      {sortable ? (
        <button
          type="button"
          onClick={sortDisabled ? undefined : onSort}
          aria-disabled={sortDisabled || undefined}
          title={sortDisabledReason}
          className={cn(
            // A button does not inherit text-transform, so restate it.
            "inline-flex items-center gap-1 uppercase",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-control",
            sortDisabled
              ? "cursor-not-allowed opacity-50"
              : "cursor-pointer hover:text-foreground",
            align === "right" && "ml-auto",
          )}
        >
          <span>{children}</span>
          <SortCaret direction={sortDirection} />
        </button>
      ) : (
        children
      )}
    </th>
  );
}
TableHeaderCell.displayName = "Table.HeaderCell";

function SortCaret({ direction }: { direction: SortDirection }) {
  if (direction === "asc") {
    return <ChevronUp className="size-3 text-primary" aria-hidden />;
  }
  if (direction === "desc") {
    return <ChevronDown className="size-3 text-primary" aria-hidden />;
  }
  return <ChevronDown className="size-3 opacity-40" aria-hidden />;
}

type TableBodyProps = HTMLAttributes<HTMLTableSectionElement>;

/**
 * The `<tbody>` for a {@link Table}. Applies row-divider borders.
 */
function TableBody({ className, ...props }: TableBodyProps) {
  return (
    <tbody
      {...props}
      className={cn("divide-y divide-muted/15", className)}
    />
  );
}
TableBody.displayName = "Table.Body";

type TableRowProps = HTMLAttributes<HTMLTableRowElement>;

/**
 * A `<tr>` with a subtle hover state. Use inside {@link TableBody}.
 */
function TableRow({ className, ...props }: TableRowProps) {
  return (
    <tr
      {...props}
      className={cn("hover:bg-overlay transition-colors", className)}
    />
  );
}
TableRow.displayName = "Table.Row";

type TableCellProps = TdHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right" | "center";
  /**
   * Takes a node, not just a string, so a two-line cell can carry a link on its
   * first line — a table whose rows each cite a different document needs the
   * citation in the row.
   */
  primary?: ReactNode;
  /**
   * A node for the same reason `primary` is one: the second line is where a
   * cell's affordances sit, so it carries the control that expands a truncated
   * cell as well as the label describing it.
   */
  secondary?: ReactNode;
};

/**
 * A `<td>` cell. Pass children for a plain cell, or `primary` + `secondary`
 * for a two-line label (primary above muted secondary). `align="right"`
 * right-aligns numeric columns.
 */
function TableCell({
  className,
  align = "left",
  primary,
  secondary,
  children,
  ...props
}: TableCellProps) {
  const alignmentClass =
    align === "right"
      ? "text-right"
      : align === "center"
        ? "text-center"
        : "text-left";
  const content =
    primary !== undefined ? (
      <div
        className={cn(
          "flex flex-col gap-1",
          align === "right" && "items-end",
          align === "center" && "items-center",
        )}
      >
        <span className="text-foreground">{primary}</span>
        {secondary ? (
          <span className="type-caption">
            {secondary}
          </span>
        ) : null}
      </div>
    ) : (
      children
    );
  return (
    <td
      {...props}
      // `break-words`: with fixed widths, an unbroken string (a long URL-like
      // holder name) would otherwise spill into the next column.
      className={cn(
        "px-3 py-3 first:pl-2 last:pr-2 break-words",
        alignmentClass,
        className,
      )}
    >
      {content}
    </td>
  );
}
TableCell.displayName = "Table.Cell";

type TableFooterProps = HTMLAttributes<HTMLDivElement>;

/**
 * The footer strip rendered below a {@link Table}. Slot for pagination or
 * per-page controls. Right-aligned by default.
 */
function TableFooter({ className, ...props }: TableFooterProps) {
  return (
    <div
      {...props}
      className={cn("flex items-center justify-end pt-3", className)}
    />
  );
}
TableFooter.displayName = "Table.Footer";

type TableEmptyProps = PropsWithChildren<HTMLAttributes<HTMLTableRowElement>> & {
  colSpan: number;
};

/**
 * A single empty-state row for a {@link Table}. Spans every column and
 * displays muted, centered text.
 */
function TableEmpty({
  colSpan,
  className,
  children,
  ...props
}: TableEmptyProps) {
  return (
    <tr {...props} className={cn(className)}>
      <td
        colSpan={colSpan}
        className="px-3 py-8 text-center type-caption"
      >
        {children}
      </td>
    </tr>
  );
}
TableEmpty.displayName = "Table.Empty";

/** A row number. Pass a 1-based index. */
export function RowIndex({ index }: { index: number }) {
  return <span className="type-caption type-figure">{index}</span>;
}

type DeltaCellProps = {
  value: number;
  format?: (n: number) => string;
  className?: string;
};

/**
 * A quarter-over-quarter delta cell. Positive values render green, negative
 * red, zero muted. Supply `format` for units (default: percent with sign).
 */
export function DeltaCell({
  value,
  format = (n) => `${n > 0 ? "+" : ""}${n.toFixed(2)}%`,
  className,
}: DeltaCellProps) {
  const color =
    value > 0
      ? "text-green-500"
      : value < 0
        ? "text-red-500"
        : "text-muted";
  return (
    <span className={cn("tabular-nums", color, className)}>
      {format(value)}
    </span>
  );
}

type DistributionBarProps = {
  value: number;
  className?: string;
};

/**
 * A thin horizontal bar sized to `value` (0..1). Used inside a table cell to
 * visualize a fraction — e.g. share of a shareholder register.
 */
export function DistributionBar({ value, className }: DistributionBarProps) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <span
      className={cn(
        "inline-block w-full max-w-[120px] h-1 bg-overlay rounded-full overflow-hidden align-middle",
        className,
      )}
      aria-hidden
    >
      <span
        className="block h-full bg-foreground/60"
        style={{ width: `${clamped * 100}%` }}
      />
    </span>
  );
}

/**
 * A compound table component: a lightly-styled `<table>` plus toolbar,
 * pagination footer, and helpers for common cell content.
 *
 * Compose as:
 *
 * ```tsx
 * <Table.Toolbar>
 *   <SearchInput … />
 * </Table.Toolbar>
 * <Table>
 *   <Table.Head>
 *     <tr>
 *       <Table.HeaderCell>#</Table.HeaderCell>
 *       <Table.HeaderCell sortable sortDirection="desc" onSort={…}>
 *         Stake
 *       </Table.HeaderCell>
 *     </tr>
 *   </Table.Head>
 *   <Table.Body>
 *     <Table.Row>
 *       <Table.Cell><RowIndex index={1} /></Table.Cell>
 *       <Table.Cell align="right">8.21%</Table.Cell>
 *     </Table.Row>
 *   </Table.Body>
 * </Table>
 * <Table.Footer><Pagination variant="subtle" … /></Table.Footer>
 * ```
 */
export const Table = Object.assign(TableRoot, {
  Root: TableRoot,
  Toolbar: TableToolbar,
  Head: TableHead,
  HeaderCell: TableHeaderCell,
  Body: TableBody,
  Row: TableRow,
  Cell: TableCell,
  Footer: TableFooter,
  Empty: TableEmpty,
});
