import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ActionButtonContent = {
  /** The icon before the label, e.g. `DownloadIcon`. */
  icon: LucideIcon;
  /** What the control does or gives, e.g. "Download", "Cite", "CSV"; or a status such as "Preparing…". */
  label: string;
  className?: string;
};

type ActionButtonProps = ActionButtonContent &
  (
    | ({ href: string } & Omit<
        ComponentProps<"a">,
        "children" | "className" | "href"
      >)
    | ({ href?: undefined } & Omit<
        ComponentProps<"button">,
        "children" | "className"
      >)
  );

/**
 * The small outlined control every page action shares (download, cite): an
 * icon and a short label ("⤓ CSV", "⤓ Download").
 * Renders a link when given `href` (a file that already exists) and a button
 * otherwise (an action run on click, such as building a zip or copying).
 */
export function ActionButton(props: ActionButtonProps) {
  const Icon = props.icon;
  const classes = cn(
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-control border border-muted/40 px-2.5 py-1 type-caption text-foreground",
    "cursor-pointer hover:border-foreground/60 transition-colors",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
    "disabled:cursor-progress disabled:opacity-70",
    props.className,
  );
  const content = (
    <>
      <Icon aria-hidden className={cn("size-3.5 shrink-0")} />
      <span>{props.label}</span>
    </>
  );

  if (props.href !== undefined) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { icon, label, className, ...anchor } = props;
    return (
      <a {...anchor} className={classes}>
        {content}
      </a>
    );
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { icon, label, className, ...button } = props;
  return (
    <button type="button" {...button} className={classes}>
      {content}
    </button>
  );
}
