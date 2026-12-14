import { PropsWithChildren, ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Footer } from "@/views/footer";
import { Navbar } from "@/views/navbar";

type StandardPageLayoutProps = {
  narrow?: boolean;
  /**
   * A side rail beside the content, such as a page's table of contents. Shown
   * from `lg` up, to the right of the content; below that there is no room
   * for a second column, and the rail is left out.
   */
  sidebar?: ReactNode;
};

/**
 * Defines a page layout with a navigation bar, footer, and narrow content area.
 */
export function StandardPageLayout({
  narrow = false,
  sidebar,
  children,
}: PropsWithChildren<StandardPageLayoutProps>) {
  return (
    // No top padding: the navbar sits flush with the viewport top, as it does in
    // `TerminalShell`, so the bar's lower edge lands at the same height on every
    // page.
    <div className="flex min-h-dvh flex-col gap-4 pb-4">
      <Navbar />
      <div className="mx-4 md:mx-12 mb-6 flex flex-1 flex-col items-center">
        {sidebar ? (
          // The content keeps the narrow width it has without a rail; the
          // rail adds its own column beside it rather than squeezing it.
          <div
            className={cn(
              "w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-12",
              // 72rem = the narrow column (max-w-4xl, 56rem) + the 13rem
              // rail + the 3rem gap, so the content is as wide as without one.
              narrow && "max-w-[72rem]",
            )}
          >
            <div className={cn("min-w-0 flex flex-col items-center")}>
              {children}
            </div>
            <aside className={cn("hidden lg:block")}>{sidebar}</aside>
          </div>
        ) : (
          <div
            className={cn(
              "w-full flex flex-col items-center",
              narrow && "max-w-4xl",
            )}
          >
            {children}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
}
