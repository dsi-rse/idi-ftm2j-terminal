import { cn } from "@/lib/utils";

type StatisticProps = {
  value: string;
  description: string;
  /** Hover text for the value, e.g. the exact figure behind a compact one. */
  title?: string;
};

/**
 * A single statistic with a value and description.
 */
export function Statistic({ value, description, title }: StatisticProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center md:items-start md:text-left gap-0 min-w-0",
      )}
    >
      <h3 className={cn("type-stat text-2xl")} title={title}>
        {value}
      </h3>
      <p className={cn("type-label text-primary")}>
        {description}
      </p>
    </div>
  );
}

type StatisticGridProps = {
  stats: StatisticProps[];
};

/**
 * A responsive, bordered grid of {@link Statistic} components.
 */
export function StatisticGrid({ stats }: StatisticGridProps) {
  // Four across only once the grid itself is 28rem wide. Keyed to the
  // viewport, the landing page's narrow text column put four tiles in about
  // 335px at 768px, and "SUBSIDIARIES" ran into the next tile.
  return (
    <div className={cn("@container")}>
      <div
        className={cn(
          "grid grid-cols-2 gap-4 @md:grid-cols-4 border-y border-y-muted/25 py-3",
        )}
      >
        {stats.map((stat) => (
          <Statistic key={stat.description} {...stat} />
        ))}
      </div>
    </div>
  );
}
