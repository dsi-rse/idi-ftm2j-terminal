import { cn } from "@/lib/utils";

/**
 * The logo for the FTM2J Terminal site: the IDI logomark beside the wordmark.
 */
export function SiteLogo() {
  return (
    <div className={cn("flex items-center gap-2.5")}>
      {/* Decorative: the link around this already names its destination. */}
      <img
        src="/idi-logomark.png"
        alt=""
        width={28}
        height={28}
        className={cn("size-7")}
      />
      {/* Bebas sits high in its line box, so the wordmark is nudged down to
          center its capitals on the mark. */}
      <span className={cn("type-wordmark translate-y-px text-2xl")}>
        FTM<span className="text-primary">2</span>J
      </span>
    </div>
  );
}
