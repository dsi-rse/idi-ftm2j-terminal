"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { CircleX, Search } from "lucide-react";
import type { Ref } from "react";

import { cn } from "@/lib/utils";

type SearchInputProps = {
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  className?: string;
  /** Greys the field out and ignores input, e.g. while the data loads. */
  disabled?: boolean;
  /** The input element, for a caller that needs to move focus into it. */
  inputRef?: Ref<HTMLInputElement>;
};

/**
 * A presentational, controlled search input styled to match the site's search
 * bar. Renders the same magnifier icon + input shell as {@link SearchBar} but
 * without any autocomplete popup, hooks, or navigation. Callers own the value.
 */
export function SearchInput({
  value,
  onValueChange,
  placeholder,
  className,
  disabled = false,
  inputRef,
}: SearchInputProps) {
  return (
    <Autocomplete.Root
      items={[]}
      mode="none"
      value={value}
      onValueChange={onValueChange}
    >
      <div className={cn("relative w-full", className)}>
        <Search
          aria-hidden
          className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 size-4 text-muted"
        />
        {/* `max-md:text-base`: iOS Safari zooms the page in when a focused
            input's text is under 16px, and does not zoom back out on blur.
            16px below `md` avoids the zoom; the desktop size is unchanged.
            The site search and the pager's page field carry the same. */}
        <Autocomplete.Input
          ref={inputRef}
          placeholder={placeholder}
          disabled={disabled}
          className="disabled:cursor-not-allowed disabled:opacity-60 bg-muted-foreground type-value max-md:text-base w-full pl-8 pr-8 py-2 placeholder:text-muted border border-muted/25 rounded-control outline-none focus:ring-0.5 focus:ring-primary focus:border-primary"
        />
        {value !== "" && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onValueChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary rounded-full"
          >
            <CircleX className="size-4" />
          </button>
        )}
      </div>
    </Autocomplete.Root>
  );
}
