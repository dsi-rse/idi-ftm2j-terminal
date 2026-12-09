"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** How long the check mark shows after a copy, in milliseconds. */
const COPIED_MS = 2000;

type CopyButtonProps = {
  /** The text written to the clipboard. */
  text: string;
  /** What is copied, for the accessible name ("Copy citation"). */
  label: string;
  className?: string;
};

/**
 * An icon-only button that copies `text` to the clipboard, then swaps its icon
 * for a check mark for two seconds so the reader knows it worked. Muted until
 * hovered, like {@link InfoButton}.
 *
 * Takes the text as a string prop rather than reading it from the page, so a
 * server component can render it next to the text it copies.
 */
export function CopyButton({ text, label, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard access can be refused (insecure context, permissions);
      // the text stays selectable, so there is nothing more to do.
    }
  }

  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      title={copied ? "Copied" : `Copy ${label}`}
      className={cn(
        "inline-flex shrink-0 text-muted cursor-pointer hover:text-foreground transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        copied && "text-primary hover:text-primary",
        className,
      )}
    >
      <Icon aria-hidden className={cn("size-4")} />
    </button>
  );
}
