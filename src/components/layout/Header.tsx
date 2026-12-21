import { Fragment, useEffect, useState, type ComponentType } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronDown,
  CircleUser,
  Gem,
  Heart,
  Languages,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  Star,
  X,
} from "lucide-react";

import logoOnDark from "@/assets/brand/logo-horizontal-on-dark.svg";
import logoOnLight from "@/assets/brand/logo-horizontal-on-light.svg";
import { SearchOverlay } from "@/components/layout/SearchOverlay";
import { GooglePlayIcon } from "@/components/ui/GooglePlayIcon";
import { GoldBarsIcon, RingIcon } from "@/components/ui/JewelleryIcons";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { useCart } from "@/hooks/use-cart";
import { useWishlist } from "@/hooks/use-wishlist";
import { categoryTree, fetchCategories } from "@/lib/catalogue";
import { SERVICES } from "@/lib/services";
import { SERVICE_FALLBACK_ICON, serviceIcon } from "@/components/layout/service-icons";
import { categories as fallbackCategories } from "@/data/products";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { LangSwitch } from "@/components/layout/LangSwitch";
import { categoryLabel } from "@/lib/strings/page-copy";
import { useT, type SiteKey } from "@/lib/strings/site";

type NavIcon = ComponentType<{ className?: string; strokeWidth?: number }>;

type NavItem = {
  label: SiteKey;
  to: string;
  icon: NavIcon;
  /** The categories panel, which is wide and reads the live category tree. */
  mega?: boolean;
  /** A plain list of child pages, hung under the pill. */
  menu?: { label: SiteKey; to: string; icon: NavIcon }[];
};

/**
 * Selling, ordering and repair sit under one Services pill rather than taking
 * a pill each. Two reasons: eight labelled pills were already pressing on the
 * row at 1280px, where the twelve pixels either side of the Urdu switch are
 * the difference between it reading and being a smudge; and the three belong
 * together in a customer's head -- they are the things the shop does to a
 * piece, as against the pieces it sells.
 */
const NAV: NavItem[] = [
  { label: "nav.collections", to: "/collections", icon: Gem, mega: true },
  { label: "nav.bridal", to: "/bridal", icon: RingIcon },
  { label: "nav.newArrivals", to: "/new-arrivals", icon: Star },
  { label: "nav.goldRate", to: "/gold-rate-in-mandi-bahauddin-today", icon: GoldBarsIcon },
  {
    label: "nav.services",
    to: "/services",
    icon: SERVICE_FALLBACK_ICON,
    menu: SERVICES.map((service) => ({
      label: service.label,
      to: service.path,
      icon: serviceIcon(service.path),
    })),
  },
  { label: "nav.ourStory", to: "/our-story", icon: BookOpen },
  { label: "nav.stores", to: "/stores", icon: MapPin },
];

/*
 * The navigation pill.
 *
 * The gold is a layer rather than a background swap. A gradient cannot be
 * transitioned, so a hover that replaced one with another would snap; fading
 * a gold layer in over the ivory gives the quarter-second ease instead.
 *
 * The text on gold is near-black, not white. White on this gold measures about
 * 2:1, which is unreadable for thirteen-pixel capitals; ink on it is 9:1.
 *
 * Active is TanStack's own data-status, so the pill for the page you are on is
 * lit with nothing to keep in sync — and it follows you into child pages, so
 * Collections stays lit on a collection and Our Story on the founder's page.
 */
const PILL =
  "group/pill relative isolate inline-flex shrink-0 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-action border font-nav font-medium uppercase transition-[transform,box-shadow,border-color,color] duration-[250ms] ease-[cubic-bezier(0.4,0,0.2,1)] before:absolute before:inset-0 before:-z-10 before:bg-gradient-to-br before:from-gold-light before:to-gold-mid before:opacity-0 before:transition-opacity before:duration-[250ms] hover:-translate-y-0.5 hover:border-gold-mid hover:text-ink hover:shadow-[0_8px_20px_rgb(166_130_44/0.22)] hover:before:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid data-[status=active]:border-gold-mid data-[status=active]:text-ink data-[status=active]:shadow-[0_6px_18px_rgb(166_130_44/0.25)] data-[status=active]:before:opacity-100 motion-reduce:transition-none motion-reduce:before:transition-none motion-reduce:hover:translate-y-0";

/*
 * Four sizes, because eight labelled pills do not fit one row until the
 * screen is wide. Measured in Montserrat: the full design with icons needs
 * about 1,760px, so it arrives at 1840px. Below that the icons step out and
 * the type tightens a step at a time, and below 1280px the menu moves into
 * the drawer.
 *
 * Only min-[…] breakpoints here, never sm/md/xl: Tailwind emits the named
 * ones after the arbitrary ones, so mixing them lets a narrower size win.
 */
const PILL_SIZE =
  "h-10 px-2.5 text-[11px] tracking-[0.06em] min-[1400px]:h-[42px] min-[1400px]:px-3 min-[1400px]:text-[11.5px] min-[1400px]:tracking-[0.08em] min-[1536px]:h-11 min-[1536px]:px-3 min-[1536px]:text-xs min-[1536px]:tracking-[1.2px] min-[1840px]:h-[52px] min-[1840px]:px-3.5 min-[1840px]:text-[13px] min-[1840px]:tracking-[1.5px]";

const PILL_IVORY =
  "border-border bg-gradient-to-br from-white to-muted text-ink shadow-[0_4px_12px_rgb(100_70_20/0.06)]";

/* Over a hero photograph: glass rather than ivory card, so the image shows. */
const PILL_GLASS =
  "border-white/25 bg-gradient-to-br from-white/15 to-white/5 text-ivory backdrop-blur-sm";

/*
 * What data-status=active draws, as a class that can be put on by hand.
 *
 * The Services pill points at /services, and the three pages it lists are
 * routes of their own rather than children of it -- /sell-your-gold is not
 * under /services -- so the router's own active state never reaches the
 * pill, and a visitor on Sell Gold saw no lit pill anywhere in the header.
 * This is that same lit look, applied when the current path is the pill's or
 * one of the pages in its list.
 */
const PILL_ACTIVE =
  "border-gold-mid text-ink shadow-[0_6px_18px_rgb(166_130_44/0.25)] before:opacity-100";

/** Is `path` this entry's own page, or one of the pages in its list? */
function covers(item: NavItem, path: string): boolean {
  const own = [item.to, ...(item.menu?.map((child) => child.to) ?? [])];
  return own.some((to) => path === to || path.startsWith(`${to}/`));
}

/*
 * The panel both drop-downs are drawn on.
 *
 * Ivory and not glass. Everything else in this header is translucent over the
 * hero, which is right for a pill with two words in it and wrong for a block
 * of twenty links: a photograph of a necklace showing through a list of
 * collection names is the one place in this header where legibility has to
 * win outright.
 *
 * The shadow is what separates it from the hero instead — deeper than the
 * site's usual lift, because it is cast onto a dark photograph rather than
 * onto paper, and a soft shadow over a dark image is invisible.
 */
/*
 * Both drop-downs are one piece of furniture: same radius, same hairline,
 * same lift. Frosted rather than solid, so what is behind the panel is
 * softened and still there -- the page does not vanish under a slab while
 * you decide where you are going. `menu-pane` in styles.css carries the
 * blur, and what the panel keeps of the page is 8% of it: enough to read as
 * glass, nowhere near enough to compete with thirteen links of gold on
 * ivory.
 */
const PANEL =
  "menu-pane rounded-[20px] shadow-[0_28px_60px_-18px_rgb(30_20_5/0.45),0_2px_8px_rgb(80_55_20/0.1)]";

/* The bridge the pointer crosses from the pill to the panel. */
const PANEL_WRAP =
  "invisible absolute start-0 top-full z-10 pt-5 opacity-0 transition-[opacity,visibility] duration-300 group-focus-within/mega:visible group-focus-within/mega:opacity-100 group-hover/mega:visible group-hover/mega:opacity-100";

const ICON_BUTTON =
  "relative grid h-11 w-11 place-items-center rounded-full transition-colors duration-[250ms] hover:text-gold-mid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid [&>svg]:transition-transform [&>svg]:duration-[250ms] hover:[&>svg]:scale-[1.08] motion-reduce:hover:[&>svg]:scale-100";

const BADGE =
  "nums absolute end-0 top-0.5 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-gold-deep px-1 text-[10px] font-semibold leading-none text-white";

/**
 * Sticky header: ivory everywhere, glass over a hero.
 *
 * `overHero` is the whole point of the second mode. Three pages pull a
 * full-bleed dark image up under the header, and there the wordmark, the
 * pills and the icons have to read against a photograph. Every other page
 * starts on the ivory ground, so solid is the default and a page has to opt
 * into the transparent treatment rather than every new page inheriting it.
 *
 * Its height lives in --header-h, which is also what those heroes pull up by,
 * so the photograph always tucks exactly under it at every breakpoint.
 */
export function Header({ overHero = false }: { overHero?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { skus } = useWishlist();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { count: cartCount } = useCart();
  const t = useT();

  /*
   * The mega menu reads the live categories, falling back to the bundled list
   * only until the query answers, so it is never empty on first paint and a
   * category added in the admin appears here without a deploy.
   */
  const { data: liveCategories } = useQuery({
    queryKey: ["categories"],
    queryFn: fetchCategories,
    staleTime: 5 * 60 * 1000,
  });

  const tree = categoryTree(
    liveCategories ?? fallbackCategories.map((c, i) => ({ ...c, sortOrder: i, parentSlug: null })),
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes the drawer, as it does any menu a keyboard can open.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const solid = !overHero || scrolled || menuOpen;
  const iconTone = solid ? "text-ink" : "text-ivory";

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-[background-color,box-shadow] duration-500",
        // The rule under the header is an inset shadow rather than a border,
        // so the header is exactly --header-h tall in both modes and a hero
        // pulled up by that much leaves no hairline of page above it.
        solid
          ? "bg-ivory shadow-[inset_0_-1px_0_var(--border),0_4px_20px_rgb(80_55_20/0.04)]"
          : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-[var(--header-h)] max-w-[1480px] items-center gap-3 px-4 min-[640px]:px-6 min-[1280px]:gap-5 min-[1536px]:px-8 min-[1840px]:max-w-[1840px]">
        {/*
          The logo, in the shop's own artwork. Two files rather than one
          recoloured by CSS: the mark is a shaded gold diamond that cannot take
          a text colour, and the wordmark is green on ivory and pale gold over a
          photograph. Both share one lockup, so swapping them moves nothing.

          The alt text is empty and the name lives on the link, so a screen
          reader announces "Al-Madina Jewellers home" once rather than twice.
        */}
        <Link
          to="/"
          aria-label={t("nav.home", { shop: SITE.name })}
          className="shrink-0 rounded-md leading-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-mid"
        >
          <img
            src={solid ? logoOnLight : logoOnDark}
            alt=""
            width={1120}
            height={300}
            /*
              The step up to 46px used to arrive at 375px, which is the width
              of the commonest phone the shop's visitors carry. At 46px the
              wordmark is 172px wide, and with the four icon targets beside it
              the row came to 398px in a 375px window: every page on the site
              scrolled sideways by seven pixels. The step now waits for 400px,
              where there is room for it.
            */
            className="h-[42px] w-auto min-[400px]:h-[46px] min-[768px]:h-[52px] min-[1280px]:h-[46px] min-[1536px]:h-[52px] min-[1840px]:h-[58px]"
          />
        </Link>

        <nav
          aria-label={t("nav.main")}
          className="hidden min-w-0 flex-1 items-center justify-center gap-1 min-[1280px]:flex min-[1400px]:gap-1.5 min-[1840px]:gap-2.5"
        >
          {NAV.map((item) => {
            /* Only an entry with a list needs this; everything else is lit by
               the router, which is one less thing to keep in step. */
            const lit = item.menu ? covers(item, pathname) : false;
            const pill = (
              <Link
                to={item.to}
                className={cn(PILL, PILL_SIZE, solid ? PILL_IVORY : PILL_GLASS, lit && PILL_ACTIVE)}
              >
                <item.icon
                  className={cn(
                    "hidden h-[18px] w-[18px] shrink-0 transition-colors group-hover/pill:text-ink group-data-[status=active]/pill:text-ink min-[1840px]:block",
                    solid ? "text-gold-mid" : "text-gold-light",
                  )}
                  strokeWidth={1.7}
                />
                {t(item.label)}
                {item.mega || item.menu ? (
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 transition-transform duration-[250ms] group-hover/mega:rotate-180 group-focus-within/mega:rotate-180 motion-reduce:transition-none"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                ) : null}
              </Link>
            );

            /*
              The Services list. The same hover-and-focus mechanics as the
              categories panel above, and the same padded bridge from the pill
              down to it, but narrow and plain: three links, not a tree. The
              pill itself still goes somewhere -- /services -- so a tap on a
              touch screen, which has no hover, lands on the page that holds
              all three rather than on nothing.
            */
            if (item.menu) {
              const children = item.menu;
              return (
                <div key={item.label} className="group/mega relative">
                  {pill}
                  <div className={cn(PANEL_WRAP, "w-[300px]")}>
                    <div className={cn(PANEL, "p-3")}>
                      <ul>
                        {children.map((child) => (
                          <li key={child.label}>
                            <Link
                              to={child.to}
                              className="group/item flex items-center gap-3 rounded-xl px-3.5 py-3 transition-colors duration-[250ms] hover:bg-champagne/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid data-[status=active]:bg-champagne/50"
                            >
                              <child.icon
                                className="h-[18px] w-[18px] shrink-0 text-gold-mid"
                                strokeWidth={1.7}
                              />
                              <span className="font-display text-lg text-ink transition-colors duration-[250ms] group-hover/item:text-gold-deep group-data-[status=active]/item:text-gold-deep">
                                {t(child.label)}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              );
            }

            if (!item.mega) return <div key={item.label}>{pill}</div>;

            return (
              <div key={item.label} className="group/mega relative">
                {pill}
                {/*
                  Opens on hover and on focus, so a keyboard reaches every
                  category by tabbing through. The top padding is a bridge: the
                  pointer crosses it from the pill to the panel without the
                  menu closing underneath it.
                */}
                <div className={cn(PANEL_WRAP, "w-[660px]")}>
                  <div className={cn(PANEL, "px-7 pt-6 pb-6")}>
                    <div className="flex items-baseline justify-between gap-6 border-b border-gold/15 pb-4">
                      <p className="font-nav text-[11px] font-medium tracking-[0.3em] text-gold-deep uppercase">
                        {t("nav.collections")}
                      </p>
                      <Link
                        to="/collections"
                        className="font-nav text-[11px] font-medium tracking-[0.18em] text-warmgrey uppercase transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid"
                      >
                        {t("nav.allCollections")}
                      </Link>
                    </div>

                    {/*
                      Columns, not a two-up grid.

                      A grid makes every row as tall as the tallest thing in
                      it, and these groups are nothing like the same height:
                      Necklace Set has five children and Bridal Sets has none,
                      so Bridal Sets was reserving five lines of empty ivory
                      beside it. Four of the seven groups have no children at
                      all, which is how a menu of seventeen links came to be
                      five hundred and sixty-eight pixels tall and mostly
                      nothing.

                      Columns have no rows, so nothing reserves anything: the
                      groups pack down one column and on to the next, and the
                      browser balances the three. `break-inside-avoid` is what
                      keeps a group's children with their heading when it
                      does. The order on screen stays the order the admin put
                      the categories in — Bridal Sets is still the first thing
                      read.
                    */}
                    <div className="mt-5 columns-3 gap-x-8 [&>*]:mb-7 [&>*]:break-inside-avoid">
                      {tree.map((c) => (
                        <div key={c.slug}>
                          <Link
                            to="/collections/$slug"
                            params={{ slug: c.slug }}
                            className="font-display text-[17px] text-ink transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid"
                          >
                            {categoryLabel(c.name, t.lang)}
                          </Link>
                          {c.children.length > 0 ? (
                            <ul className="mt-2 space-y-1.5 border-s border-gold/20 ps-3">
                              {c.children.map((child) => (
                                <li key={child.slug}>
                                  <Link
                                    to="/collections/$slug"
                                    params={{ slug: child.slug }}
                                    className="text-[13.5px] text-warmgrey transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid"
                                  >
                                    {categoryLabel(child.name, t.lang)}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        {/*
          Utilities. Each sits in a forty-four-pixel target: what WCAG asks
          for, and four more pixels than these had. They are transparent
          circles around an icon, so nothing moved on screen but the focus
          ring; what changed under a thumb is the four pixels it was missing
          by, in the corner of the screen farthest from it.

          On a phone the wishlist moves into the drawer — with its count —
          which is what makes room for WhatsApp beside search and the bag.
        */}
        <div className="ms-auto flex shrink-0 items-center gap-0.5 min-[768px]:gap-1.5 min-[1280px]:ms-0 min-[1280px]:gap-2 min-[1400px]:gap-3">
          <span
            className={cn(
              "mx-1 hidden h-8 w-px min-[1280px]:block",
              solid ? "bg-gold-light" : "bg-white/30",
            )}
            aria-hidden="true"
          />

          {/* From tablet width up; on a phone the row has no room for it and
              it sits in the menu instead, first, where it is found. */}
          <LangSwitch className={cn(iconTone, "hidden min-[768px]:inline-grid")} />

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t("nav.search")}
            className={cn(ICON_BUTTON, iconTone)}
          >
            <Search className="h-[23px] w-[23px]" strokeWidth={1.4} />
          </button>

          {/*
            The customer's own page of the shop's book. It was reachable only
            from the footer, which is a long way down for the one link a
            returning customer comes back for. Beside the wishlist rather than
            in the icon row's far end, because both are "mine" rather than
            "the shop's". It follows the wishlist into the drawer below 768px,
            where the row has no space for another target.
          */}
          <Link
            to="/account"
            aria-label={t("nav.account")}
            title={t("nav.account")}
            className={cn(ICON_BUTTON, iconTone, "hidden min-[768px]:grid")}
          >
            <CircleUser className="h-[23px] w-[23px]" strokeWidth={1.4} />
          </Link>

          <Link
            to="/wishlist"
            aria-label={
              skus.length > 0 ? t("nav.wishlistCount", { n: skus.length }) : t("nav.wishlist")
            }
            className={cn(ICON_BUTTON, iconTone, "hidden min-[768px]:grid")}
          >
            <Heart className="h-[23px] w-[23px]" strokeWidth={1.4} />
            {skus.length > 0 && <span className={BADGE}>{skus.length}</span>}
          </Link>

          <Link
            to="/cart"
            aria-label={
              cartCount === 0
                ? t("nav.order")
                : t(cartCount === 1 ? "nav.orderCountOne" : "nav.orderCount", { n: cartCount })
            }
            className={cn(ICON_BUTTON, iconTone)}
          >
            <ShoppingBag className="h-[23px] w-[23px]" strokeWidth={1.4} />
            {cartCount > 0 && <span className={BADGE}>{cartCount}</span>}
          </Link>

          <a
            href={`https://wa.me/${SITE.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("nav.whatsapp")}
            className={cn(ICON_BUTTON, iconTone)}
          >
            <WhatsAppIcon className="h-[25px] w-[25px]" />
          </a>

          {/*
            The Android app. Hidden below 768px, where the row has no space for
            a sixth target — the drawer carries it there, as it does the
            wishlist.
          */}
          <a
            href={SITE.playStore}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("nav.playStore")}
            title={t("nav.playStore")}
            className={cn(ICON_BUTTON, iconTone, "hide-in-app hidden min-[768px]:grid")}
          >
            <GooglePlayIcon className="h-[22px] w-[22px]" />
          </a>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            className={cn(ICON_BUTTON, iconTone, "min-[1280px]:hidden")}
          >
            {menuOpen ? (
              <X className="h-6 w-6" strokeWidth={1.4} />
            ) : (
              <Menu className="h-6 w-6" strokeWidth={1.4} />
            )}
          </button>
        </div>
      </div>

      {/* Drawer: the same pills, full width, below 1280px. */}
      {menuOpen && (
        <div
          id="site-menu"
          className="max-h-[calc(100dvh-var(--header-h))] overflow-y-auto border-t border-border bg-ivory min-[1280px]:hidden"
        >
          <nav
            aria-label={t("nav.main")}
            className="mx-auto grid max-w-3xl gap-2.5 px-4 py-5 min-[640px]:grid-cols-2 min-[640px]:px-6"
          >
            <LangSwitch
              onSwitched={() => setMenuOpen(false)}
              className={cn(
                PILL,
                PILL_IVORY,
                "h-14 justify-start gap-3 px-4 text-[13px] tracking-[1.4px] min-[768px]:hidden",
              )}
              icon={
                <Languages
                  className="h-5 w-5 shrink-0 text-gold-mid transition-colors group-hover/pill:text-ink"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              }
            />
            {/*
              The drawer has no hover, so a pill with a list under it is shown
              opened: the parent, then its children indented below it. Three
              more rows in a drawer that already scrolls costs nothing, and a
              menu that only opens on hover would be unreachable here.
            */}
            {NAV.map((item) => {
              const parent = (
                <Link
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    PILL,
                    PILL_IVORY,
                    "h-14 justify-start gap-3 px-4 text-[13px] tracking-[1.4px]",
                    /* A pill that is a grid item is stretched by the grid; one
                       that heads its own group sits in a plain div and would
                       shrink to its text, which reads as a stray short pill
                       among full-width ones. */
                    item.menu && "w-full",
                    item.menu && covers(item, pathname) && PILL_ACTIVE,
                  )}
                >
                  <item.icon
                    className="h-5 w-5 shrink-0 text-gold-mid transition-colors group-hover/pill:text-ink group-data-[status=active]/pill:text-ink"
                    strokeWidth={1.7}
                  />
                  {t(item.label)}
                </Link>
              );

              if (!item.menu) return <Fragment key={item.label}>{parent}</Fragment>;

              /*
                The group takes a row of its own. The drawer is two columns
                from 640px up, and children dropped into it as plain siblings
                were dealt across the columns -- Sell Gold landed beside
                Services rather than under it, and the indent then read as a
                misalignment. Spanning both columns keeps the three together
                under the pill they belong to, indented as a set.
              */
              return (
                <div key={item.label} className="min-[640px]:col-span-2">
                  {parent}
                  <div className="mt-2.5 grid gap-2.5 ps-5 min-[640px]:grid-cols-3 min-[640px]:ps-8">
                    {item.menu.map((child) => (
                      <Link
                        key={child.label}
                        to={child.to}
                        onClick={() => setMenuOpen(false)}
                        className={cn(
                          PILL,
                          PILL_IVORY,
                          "h-12 justify-start gap-3 px-4 text-[12px] tracking-[1.2px] text-ink/80",
                        )}
                      >
                        <child.icon
                          className="h-[18px] w-[18px] shrink-0 text-gold-mid transition-colors group-hover/pill:text-ink group-data-[status=active]/pill:text-ink"
                          strokeWidth={1.7}
                        />
                        {t(child.label)}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
            <Link
              to="/account"
              onClick={() => setMenuOpen(false)}
              className={cn(
                PILL,
                PILL_IVORY,
                "h-14 justify-start gap-3 px-4 text-[13px] tracking-[1.4px] min-[768px]:hidden",
              )}
            >
              <CircleUser
                className="h-5 w-5 shrink-0 text-gold-mid transition-colors group-hover/pill:text-ink group-data-[status=active]/pill:text-ink"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              {t("nav.account")}
            </Link>
            <Link
              to="/wishlist"
              onClick={() => setMenuOpen(false)}
              className={cn(
                PILL,
                PILL_IVORY,
                "h-14 justify-start gap-3 px-4 text-[13px] tracking-[1.4px] min-[768px]:hidden",
              )}
            >
              <Heart
                className="h-5 w-5 shrink-0 text-gold-mid transition-colors group-hover/pill:text-ink group-data-[status=active]/pill:text-ink"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              {t("nav.wishlist")}
              {skus.length > 0 && (
                <span className="nums ms-auto grid h-[19px] min-w-[19px] place-items-center rounded-full bg-gold-deep px-1 text-[10px] font-semibold leading-none tracking-normal text-white">
                  {skus.length}
                </span>
              )}
            </Link>
            {/* Below 768px this is the only way to the app; above it, the icon. */}
            <a
              href={SITE.playStore}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className={cn(
                PILL,
                PILL_IVORY,
                "hide-in-app h-14 justify-start gap-3 px-4 text-[13px] tracking-[1.4px] min-[768px]:hidden",
              )}
            >
              <GooglePlayIcon className="h-5 w-5 shrink-0 text-gold-mid transition-colors group-hover/pill:text-ink" />
              {t("nav.getApp")}
            </a>
          </nav>
        </div>
      )}

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
