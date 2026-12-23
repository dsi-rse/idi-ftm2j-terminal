"use client";

import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { NavigationMenu } from "@base-ui/react/navigation-menu";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, {
  createContext,
  type Dispatch,
  type PropsWithChildren,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

type NavbarContext = {
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>>;
  /**
   * Closes the menu. Pass `handOffFocus` when the page the link opens moves
   * focus itself, so the menu does not pull it back to its trigger.
   */
  close: (options?: { handOffFocus?: boolean }) => void;
  /** Whether the last close handed focus off to the page. */
  focusHandedOff: () => boolean;
  brand: ReactNode;
  setBrand: Dispatch<SetStateAction<ReactNode>>;
  extras: ReactNode;
  setExtras: Dispatch<SetStateAction<ReactNode>>;
};

/**
 * The context for the {@link Navbar} compound component.
 */
const NavbarContext = createContext<NavbarContext | null>(null);

/**
 * Context provider for the {@link Navbar} compound component.
 */
const NavbarProvider = ({ children }: PropsWithChildren) => {
  const [isOpen, setIsOpen] = useState(false);
  const [brand, setBrand] = useState<ReactNode>(null);
  const [extras, setExtras] = useState<ReactNode>(null);
  // Set when a link that moves focus itself closes the menu, cleared when it
  // opens again. Read when the dialog decides where focus goes on close.
  const handedOff = useRef(false);
  const close = ({ handOffFocus = false }: { handOffFocus?: boolean } = {}) => {
    handedOff.current = handOffFocus;
    setIsOpen(false);
  };
  const focusHandedOff = () => handedOff.current;
  const openChange: Dispatch<SetStateAction<boolean>> = (next) => {
    setIsOpen((prev) => {
      const open = typeof next === "function" ? next(prev) : next;
      if (open) handedOff.current = false;
      return open;
    });
  };
  return (
    <NavbarContext.Provider
      value={{
        isOpen,
        setIsOpen: openChange,
        close,
        focusHandedOff,
        brand,
        setBrand,
        extras,
        setExtras,
      }}
    >
      {children}
    </NavbarContext.Provider>
  );
};

/**
 * A hook for using navigation bar context within a {@link NavbarProvider} subtree.
 */
function useNavbar() {
  const context = React.useContext(NavbarContext);
  if (context === null) {
    throw new Error("useNavbar must be used within a NavbarProvider");
  }
  return context;
}

type NavbarLinkProps = {
  href: string;
  /** A glyph shown before the label. */
  icon?: ReactNode;
  /**
   * Show only the icon in the desktop bar, keeping the label for screen
   * readers and as a hover title. The mobile menu always shows the label
   * beside the icon.
   */
  iconOnly?: boolean;
  /**
   * The page this link opens moves focus itself (the search link focuses the
   * companies search rail), so the mobile menu leaves focus alone on close.
   */
  handsOffFocus?: boolean;
};

/**
 * The root of the {@link Navbar} compound component.
 * Defines a shell that distributes space evenly among
 * its children and applies margin and padding.
 */
function NavbarRoot({
  children,
  className,
}: PropsWithChildren<{
  /**
   * Extra classes for the bar's inner row. The terminal shell uses it only to
   * make up the document scrollbar gutter it drops, so the bar sits in the
   * same place in the window on every page.
   */
  className?: string;
}>) {
  return (
    <NavbarProvider>
      {/* Border and shadow together mark the bar's lower edge against page
          content that otherwise shares its background. The hairline does the
          work in dark mode, where a black shadow has nothing to darken; the
          shadow adds depth in light mode, where the content reads as sliding
          under the bar on the terminal shell's scrolling pane. */}
      <NavigationMenu.Root className="relative z-20 border-b border-muted/40 bg-background/95 shadow-sm backdrop-blur">
        {/* The same margins on every page, so the brand and links never move
            as a reader navigates. From `lg` they are the company page's
            edges: 12px on the left, where the search panel's content starts,
            and 16px on the right, the content pane's padding. Below `lg` the
            phone menu repeats `mx-4 md:mx-12`, so the bar keeps those there
            and the brand does not jump when the menu opens. */}
        <div
          className={cn(
            "mx-4 md:mx-12 lg:ml-3 lg:mr-4 py-3 flex items-center gap-4",
            className,
          )}
        >
          {children}
        </div>
      </NavigationMenu.Root>
    </NavbarProvider>
  );
}

/**
 * The navigation bar home page link. Wraps the site brand (e.g., name, logo).
 * Also publishes its content into context so the mobile modal can render a
 * matching copy in its own header.
 */
function NavbarBrand({ children }: PropsWithChildren) {
  const { setBrand } = useNavbar();
  useEffect(() => {
    setBrand(children);
  }, [children, setBrand]);
  return (
    <Link href="/" aria-label="Home page">
      {children}
    </Link>
  );
}
NavbarBrand.displayName = "Navbar.Brand";

/**
 * A trailing slot for auxiliary controls (e.g., a theme toggle).
 *
 * Renders inline on desktop as a peer of {@link NavbarList}. On mobile, the
 * same children are also rendered inside the fullscreen menu modal, below a
 * thin transparent horizontal rule that separates them from the nav links.
 */
function NavbarExtras({ children }: PropsWithChildren) {
  const { setExtras } = useNavbar();
  useEffect(() => {
    setExtras(children);
  }, [children, setExtras]);
  return (
    <div className="hidden lg:flex items-center gap-2 lg:ml-4">{children}</div>
  );
}
NavbarExtras.displayName = "Navbar.Extras";

/**
 * Renders a responsive, unordered list (`ul`) of navigation bar items.
 * On viewports below the `lg` breakpoint, opens the same items inside a
 * fullscreen modal via Base UI's Dialog.
 */
function NavbarList({ children }: PropsWithChildren) {
  const { isOpen, setIsOpen, close, focusHandedOff, brand, extras } =
    useNavbar();
  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <NavigationMenu.List className="hidden lg:flex ml-auto items-center gap-6 text-value list-none p-0 m-0">
        {children}
      </NavigationMenu.List>
      <Dialog.Trigger
        render={
          <Button
            type="button"
            aria-label={isOpen ? "Close menu" : "Open menu"}
            aria-controls="mobile-nav-menu"
            className="ml-auto p-2 rounded-control bg-transparent border-0 cursor-pointer text-muted hover:bg-overlay hover:text-foreground lg:hidden"
          />
        }
      >
        {isOpen ? (
          <X className="size-4" aria-hidden />
        ) : (
          <Menu className="size-4" aria-hidden />
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 lg:hidden" />
        <Dialog.Popup
          id="mobile-nav-menu"
          // A link whose page takes focus -- the search link focuses the
          // companies search rail -- keeps the menu from pulling focus back to
          // its trigger as it closes. Every other close returns it there.
          finalFocus={() => !focusHandedOff()}
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-background transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 lg:hidden",
          )}
        >
          <Dialog.Title className="sr-only">Site navigation</Dialog.Title>
          <div className="mx-4 md:mx-12 py-3 flex items-center justify-between gap-4">
            <Link href="/" aria-label="Home page" onClick={() => close()}>
              {brand}
            </Link>
            <Dialog.Close
              render={
                <Button
                  type="button"
                  aria-label="Close menu"
                  className="p-2 rounded-control bg-transparent border-0 cursor-pointer text-muted hover:bg-overlay hover:text-foreground"
                />
              }
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>
          <NavigationMenu.List className="mx-4 md:mx-12 py-6 flex flex-col gap-4 text-lg list-none p-0 m-0">
            {children}
          </NavigationMenu.List>
          {extras ? (
            <>
              <hr
                aria-hidden
                className="mx-4 md:mx-12 border-0 border-t border-foreground/10"
              />
              <div className="mx-4 md:mx-12 py-6 flex items-center justify-between gap-4">
                {extras}
              </div>
            </>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
NavbarList.displayName = "Navbar.List";

/**
 * A navigation bar list item (`li`). Serves as a container for
 * heterogeneous content like links, buttons, dropdowns, etc.
 */
function NavbarListItem({ children }: PropsWithChildren) {
  return <NavigationMenu.Item>{children}</NavigationMenu.Item>;
}
NavbarListItem.displayName = "Navbar.List.Item";

/**
 * A responsive navigation bar link.
 */
function NavbarLink({
  href,
  icon,
  iconOnly = false,
  handsOffFocus = false,
  children,
}: PropsWithChildren<NavbarLinkProps>) {
  const { close } = useNavbar();
  const pathname = usePathname();
  // Match the section, not just the exact page, so /companies/<id> still marks
  // Companies as current. "/" would prefix-match everything, so it is exact.
  // An href with a query (the search link's "/companies?focus=search") never matches a
  // pathname, so it is never marked current.
  const isCurrent =
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const state = isCurrent
    ? "text-foreground border-primary"
    : "text-muted border-transparent hover:text-foreground";
  return (
    <>
      <NavigationMenu.Link
        render={<Link href={href} />}
        aria-current={isCurrent ? "page" : undefined}
        // The label is visually hidden when icon-only; the title gives sighted
        // mouse users the same name on hover.
        title={iconOnly && icon && typeof children === "string" ? children : undefined}
        className={cn(
          "hidden lg:flex items-center gap-2 py-1 border-b-2",
          state,
        )}
      >
        {icon}
        <span className={cn(iconOnly && icon && "sr-only")}>{children}</span>
      </NavigationMenu.Link>
      <NavigationMenu.Link
        render={<Link href={href} />}
        onClick={() => close({ handOffFocus: handsOffFocus })}
        aria-current={isCurrent ? "page" : undefined}
        className={cn("flex items-center gap-2 py-1 border-b-2 lg:hidden", state)}
      >
        {icon}
        {children}
      </NavigationMenu.Link>
    </>
  );
}
NavbarLink.displayName = "Navbar.Link";

/**
 * Wraps and customizes the Base UI {@link NavigationMenu} component.
 */
export const Navbar = Object.assign(NavbarRoot, {
  Brand: NavbarBrand,
  List: Object.assign(NavbarList, {
    Item: NavbarListItem,
  }),
  Link: NavbarLink,
  Extras: NavbarExtras,
});
