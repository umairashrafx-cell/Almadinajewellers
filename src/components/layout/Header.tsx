import { useEffect, useState, type ComponentType } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Banknote,
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronRight,
  CircleUser,
  Gem,
  HandCoins,
  Heart,
  Languages,
  MapPin,
  Menu,
  Scale,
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
import { TextLink } from "@/components/ui/TextLink";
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
  /** A plain list of child pages, hung under the entry. */
  menu?: { label: SiteKey; to: string; icon: NavIcon }[];
};

/**
 * Selling, ordering and repair sit under one Services entry rather than taking
 * one each: they belong together in a customer's head -- they are the things
 * the shop does to a piece, as against the pieces it sells.
 */
const NAV: NavItem[] = [
  { label: "nav.collections", to: "/collections", icon: Gem, mega: true },
  { label: "nav.bridal", to: "/bridal", icon: RingIcon },
  { label: "nav.newArrivals", to: "/new-arrivals", icon: Star },
  { label: "nav.goldRate", to: "/gold-rate-in-mandi-bahauddin-today", icon: GoldBarsIcon },
  {
    label: "nav.calculators",
    to: "/zakat-calculator",
    icon: Calculator,
    menu: [
      { label: "nav.zakat", to: "/zakat-calculator", icon: HandCoins },
      { label: "nav.goldCalculator", to: "/gold-calculator", icon: Scale },
      { label: "nav.cashToGold", to: "/cash-to-gold", icon: Banknote },
    ],
  },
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
 * A navigation entry: words at rest, a pill when it is pointed at or when it is
 * the page you are on. Seven bordered pills in small capitals beside seven icons
 * asked for fourteen looks before a visitor had read one word.
 *
 * Active is TanStack's own data-status, so the entry for the page you are on is
 * lit with nothing to keep in sync, and it follows you into child pages.
 */
const NAV_LINK =
  "inline-flex h-10 items-center gap-0.5 whitespace-nowrap rounded-action px-2.5 text-[15px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid";

const NAV_SOLID =
  "text-ink hover:bg-champagne/45 data-[status=active]:bg-champagne/60 data-[status=active]:text-primary";

/* Over a hero photograph. */
const NAV_GLASS =
  "text-ivory hover:bg-ivory/15 data-[status=active]:bg-ivory/20 data-[status=active]:text-ivory";

/*
 * What data-status=active draws, as a class that can be put on by hand.
 *
 * Services points at /services, and the pages it lists are routes of their own
 * rather than children of it -- /sell-your-gold is not under /services -- so
 * the router's own active state never reaches it. This is that same lit look,
 * applied when the current path is the entry's or one of the pages in its list.
 */
const NAV_LIT = { solid: "bg-champagne/60 text-primary", glass: "bg-ivory/20" };

/** Is `path` this entry's own page, or one of the pages in its list? */
function covers(item: NavItem, path: string): boolean {
  const own = [item.to, ...(item.menu?.map((child) => child.to) ?? [])];
  return own.some((to) => path === to || path.startsWith(`${to}/`));
}

/*
 * The panel both drop-downs are drawn on: ivory, not glass. A photograph of a
 * necklace showing through a list of collection names is the one place in this
 * header where legibility has to win outright. `menu-pane` in styles.css keeps
 * 8% of the page behind it, softened.
 */
const PANEL =
  "menu-pane rounded-2xl shadow-[0_28px_60px_-18px_rgb(30_20_5/0.45),0_2px_8px_rgb(80_55_20/0.1)]";

/* The bridge the pointer crosses from the entry to the panel. */
const PANEL_WRAP =
  "invisible absolute start-0 top-full z-10 pt-4 opacity-0 transition-[opacity,visibility] duration-200 group-focus-within/mega:visible group-focus-within/mega:opacity-100 group-hover/mega:visible group-hover/mega:opacity-100";

const ICON_BUTTON =
  "relative grid h-11 w-11 place-items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold-mid";

const BADGE =
  "nums absolute end-0 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold-deep px-1 text-xs font-semibold leading-none text-white";

/* The drawer's second group: what is mine, and the ways to reach the shop. */
const DRAWER_ACTION =
  "flex h-12 items-center gap-3 rounded-action border border-gold/40 px-4 text-[15px] font-medium text-ink transition-colors hover:bg-champagne/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid data-[status=active]:bg-champagne/60";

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
  const iconTone = solid ? "text-ink hover:bg-champagne/45" : "text-ivory hover:bg-ivory/15";
  const navTone = solid ? NAV_SOLID : NAV_GLASS;
  const close = () => setMenuOpen(false);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-[background-color,box-shadow] duration-300",
        // The rule under the header is an inset shadow rather than a border,
        // so the header is exactly --header-h tall in both modes and a hero
        // pulled up by that much leaves no hairline of page above it.
        solid ? "bg-ivory shadow-[inset_0_-1px_0_var(--border)]" : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-[var(--header-h)] max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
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
          {/* 40px below 400px: any wider and the four 44px targets beside it
              push the row past a 375px screen, and every page scrolls sideways. */}
          <img
            src={solid ? logoOnLight : logoOnDark}
            alt=""
            width={1120}
            height={300}
            className="h-10 w-auto min-[400px]:h-11 md:h-12"
          />
        </Link>

        <nav aria-label={t("nav.main")} className="ms-4 hidden min-w-0 flex-1 items-center xl:flex">
          {NAV.map((item) => {
            /* Only an entry with a list needs this; everything else is lit by
               the router, which is one less thing to keep in step. */
            const lit = item.menu ? covers(item, pathname) : false;
            const entry = (
              <Link
                to={item.to}
                className={cn(NAV_LINK, navTone, lit && NAV_LIT[solid ? "solid" : "glass"])}
              >
                {t(item.label)}
                {item.mega || item.menu ? (
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-200 group-hover/mega:rotate-180 group-focus-within/mega:rotate-180 motion-reduce:transition-none"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : null}
              </Link>
            );

            /*
              The Services list and the calculators. The entry itself still
              goes somewhere -- /services holds all three, and Calculators opens
              the first of its own -- so a tap on a touch screen, which has no
              hover, lands on a page rather than on nothing.
            */
            if (item.menu) {
              return (
                <div key={item.label} className="group/mega relative">
                  {entry}
                  <div className={cn(PANEL_WRAP, "w-[280px]")}>
                    <ul className={cn(PANEL, "p-2")}>
                      {item.menu.map((child) => (
                        <li key={child.label}>
                          <Link
                            to={child.to}
                            className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] font-medium text-ink transition-colors duration-200 hover:bg-champagne/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold-mid data-[status=active]:bg-champagne/50"
                          >
                            <child.icon
                              className="h-[18px] w-[18px] shrink-0 text-gold-mid"
                              strokeWidth={1.6}
                            />
                            {t(child.label)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            }

            if (!item.mega) return <div key={item.label}>{entry}</div>;

            return (
              <div key={item.label} className="group/mega relative">
                {entry}
                {/*
                  Opens on hover and on focus, so a keyboard reaches every
                  category by tabbing through. The top padding is a bridge: the
                  pointer crosses it from the entry to the panel without the
                  menu closing underneath it.
                */}
                <div className={cn(PANEL_WRAP, "w-[680px]")}>
                  <div className={cn(PANEL, "px-8 pb-6 pt-8")}>
                    {/*
                      Columns, not a grid: the groups are nothing like the same
                      height, and a grid row is as tall as its tallest group.
                      `break-inside-avoid` keeps a group's children with their
                      heading. The order stays the order the admin put the
                      categories in.
                    */}
                    <div className="columns-3 gap-x-8 [&>*]:mb-6 [&>*]:break-inside-avoid">
                      {tree.map((c) => (
                        <div key={c.slug}>
                          <Link
                            to="/collections/$slug"
                            params={{ slug: c.slug }}
                            className="text-[15px] font-semibold text-primary transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid"
                          >
                            {categoryLabel(c.name, t.lang)}
                          </Link>
                          {c.children.length > 0 ? (
                            <ul className="mt-2 space-y-2">
                              {c.children.map((child) => (
                                <li key={child.slug}>
                                  <Link
                                    to="/collections/$slug"
                                    params={{ slug: child.slug }}
                                    className="text-sm text-warmgrey transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid"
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
                    <div className="border-t border-gold/25 pt-3">
                      <TextLink to="/collections">{t("nav.allCollections")}</TextLink>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        {/*
          Utilities, each in a forty-four-pixel target. WhatsApp and the app
          are in the strip above and in the drawer; the wishlist stays in the
          row on a phone, because its count is the thing worth seeing.
        */}
        <div className="ms-auto flex shrink-0 items-center md:gap-1">
          {/* From tablet width up; on a phone the row has no room for it and
              it sits in the menu instead. */}
          <LangSwitch className={cn(iconTone, "hidden md:inline-grid")} />

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t("nav.search")}
            className={cn(ICON_BUTTON, iconTone)}
          >
            <Search className="h-[22px] w-[22px]" strokeWidth={1.5} />
          </button>

          {/* The customer's own page of the shop's book. In the drawer below
              768px, where the row has no space for another target. */}
          <Link
            to="/account"
            aria-label={t("nav.account")}
            title={t("nav.account")}
            className={cn(ICON_BUTTON, iconTone, "hidden md:grid")}
          >
            <CircleUser className="h-[22px] w-[22px]" strokeWidth={1.5} />
          </Link>

          <Link
            to="/wishlist"
            aria-label={
              skus.length > 0 ? t("nav.wishlistCount", { n: skus.length }) : t("nav.wishlist")
            }
            className={cn(ICON_BUTTON, iconTone)}
          >
            <Heart className="h-[22px] w-[22px]" strokeWidth={1.5} />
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
            <ShoppingBag className="h-[22px] w-[22px]" strokeWidth={1.5} />
            {cartCount > 0 && <span className={BADGE}>{cartCount}</span>}
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            className={cn(ICON_BUTTON, iconTone, "xl:hidden")}
          >
            {menuOpen ? (
              <X className="h-6 w-6" strokeWidth={1.5} />
            ) : (
              <Menu className="h-6 w-6" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {/* The drawer, below 1280px. */}
      {menuOpen && (
        <div
          id="site-menu"
          className="value-in max-h-[calc(100dvh-var(--header-h))] overflow-y-auto overscroll-contain border-t border-border bg-ivory xl:hidden"
        >
          <nav
            aria-label={t("nav.main")}
            className="mx-auto max-w-7xl px-4 pb-8 pt-2 sm:px-6 lg:px-8"
          >
            <ul className="md:columns-2 md:gap-x-12">
              {NAV.map((item) => (
                <li key={item.label} className="break-inside-avoid border-b border-gold/20">
                  <Link
                    to={item.to}
                    onClick={close}
                    className="group/row flex min-h-14 items-center gap-4 text-lg font-medium text-ink transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold-mid data-[status=active]:text-gold-deep"
                  >
                    <item.icon className="h-5 w-5 shrink-0 text-gold-mid" strokeWidth={1.6} />
                    {t(item.label)}
                    <ChevronRight
                      className="ms-auto h-4 w-4 text-warmgrey/70 rtl:-scale-x-100"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  </Link>
                  {/*
                    The drawer has no hover, so an entry with a list under it is
                    shown opened: the parent, then its children under the words.
                  */}
                  {item.menu ? (
                    <ul className="pb-2 ps-9">
                      {item.menu.map((child) => (
                        <li key={child.label}>
                          <Link
                            to={child.to}
                            onClick={close}
                            className="flex min-h-11 items-center text-base text-warmgrey transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold-mid data-[status=active]:text-gold-deep"
                          >
                            {t(child.label)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>

            <div className="mt-6 grid gap-2.5 min-[420px]:grid-cols-2 md:grid-cols-3">
              <LangSwitch
                onSwitched={close}
                className={cn(DRAWER_ACTION, "md:hidden")}
                icon={
                  <Languages
                    className="h-5 w-5 shrink-0 text-gold-mid"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                }
              />
              <Link to="/account" onClick={close} className={cn(DRAWER_ACTION, "md:hidden")}>
                <CircleUser
                  className="h-5 w-5 shrink-0 text-gold-mid"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                {t("nav.account")}
              </Link>
              <a
                href={`https://wa.me/${SITE.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className={DRAWER_ACTION}
              >
                <WhatsAppIcon className="h-5 w-5 shrink-0 text-gold-mid" />
                {t("nav.whatsapp")}
              </a>
              <a
                href={SITE.playStore}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className={cn(DRAWER_ACTION, "hide-in-app")}
              >
                <GooglePlayIcon className="h-5 w-5 shrink-0 text-gold-mid" />
                {t("nav.getApp")}
              </a>
            </div>
          </nav>
        </div>
      )}

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
