import { Gem, Heart, Home, Menu, PencilRuler, ShoppingBag } from "lucide-react";
import { useEffect, useState, type ComponentType, type SVGProps } from "react";

import { useCart } from "@/hooks/use-cart";
import { fetchRateSnapshot } from "@/lib/rates";
import { useSlidingPill } from "@/lib/sliding-pill";
import { cn } from "@/lib/utils";

import { MoneyProvider } from "./components/Money";
import { NecklaceBustIcon } from "./components/NecklaceBustIcon";
import { PushHousekeeping } from "./components/PushHousekeeping";
import { ReviewPrompt } from "./components/ReviewPrompt";
import { ShortcutHousekeeping } from "./components/ShortcutHousekeeping";
import { SideDrawer } from "./components/SideDrawer";
import { RATES_KEY, useCached } from "./lib/cache";
import { getSettings, startView } from "./lib/settings";
import { openShop } from "./lib/shop";
import { viewFromHistory, type View } from "./lib/views";
import { AccountScreen } from "./screens/AccountScreen";
import { AppointmentScreen } from "./screens/AppointmentScreen";
import { CalculatorScreen } from "./screens/CalculatorScreen";
import { ContactScreen } from "./screens/ContactScreen";
import { CustomOrderScreen } from "./screens/CustomOrderScreen";
import { FounderScreen } from "./screens/FounderScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { PiecesScreen } from "./screens/PiecesScreen";
import { PortfolioScreen } from "./screens/PortfolioScreen";
import { RateScreen } from "./screens/RateScreen";
import { SavedScreen } from "./screens/SavedScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { StoreScreen } from "./screens/StoreScreen";
import { StoryScreen } from "./screens/StoryScreen";
import { ZakatScreen } from "./screens/ZakatScreen";
import { applyLang } from "@/lib/i18n";
import { useT, type AppKey } from "./lib/strings";

/**
 * The app's own screens, and a door to the rest of the shop.
 *
 * Everything here is bundled in the APK and works with no connection: the
 * board as it was last seen, the calculator that works from it, the pieces
 * already saved, the catalogue as the phone last fetched it, and the shop's
 * own address and hours, which never change and are what somebody needs when
 * nothing will load at all. The forms, the cart and the rest stay on the
 * website, which opens in this same WebView — the back button brings you home.
 *
 * No router: a handful of screens, a tab bar and a drawer do not need one, and
 * a router would put a second idea of what a page is next to the website's.
 * What the screens do borrow is history, because that is what Android's back
 * button actually is — see lib/views.ts.
 */

/** Lucide's icons and the shop's own, standing in the same row. */
type TabIcon = ComponentType<SVGProps<SVGSVGElement>>;

/**
 * The bar is five things, and the drawer is everything else.
 *
 * Not a shortlist of the screens: a shortlist of the reasons somebody opens
 * this app. The front door, today's figure, what is in the cases, what they
 * have already picked out, and the piece they want made — the calculator and
 * the shop's address are needed too, and needed once, so they are in the
 * drawer, which is what a drawer is for.
 *
 * Five across a 360px phone leaves seventy-two pixels a tab. "Custom" is the
 * longest word in the bar and needs about forty-five of them at the house
 * size, which is why it is not "Custom Order".
 */
const TABS: ReadonlyArray<{ id: View; label: AppKey; icon: TabIcon }> = [
  { id: "home", label: "tab.home", icon: Home },
  { id: "rate", label: "tab.rate", icon: Gem },
  { id: "pieces", label: "tab.pieces", icon: NecklaceBustIcon },
  { id: "saved", label: "tab.saved", icon: Heart },
  { id: "custom", label: "tab.custom", icon: PencilRuler },
];

/** Whether a history entry is one with the drawer open over it. */
function drawerFromHistory(state: unknown): boolean {
  return Boolean((state as { drawer?: unknown } | null | undefined)?.drawer);
}

/**
 * Which way a move between screens went, for the screen's arrival.
 *
 * Only a move from one tab in the bar to another has a side: the new screen
 * comes in from the side its tab is on. A screen out of the drawer, or back
 * to one, has none, and rises into place instead (see screen-in in index.css).
 * Held with the view rather than worked out from it afterwards, because the
 * animation is keyed on the element and a direction that changed on a later
 * render would start it again.
 */
type Screen = { view: View; dir: "next" | "back" | null };

function arrive(from: Screen, next: View): Screen {
  if (from.view === next) return from;
  const was = TABS.findIndex((tab) => tab.id === from.view);
  const now = TABS.findIndex((tab) => tab.id === next);
  if (was < 0 || now < 0) return { view: next, dir: null };
  return { view: next, dir: now > was ? "next" : "back" };
}

export function App() {
  const t = useT();

  /*
   * English or Urdu, applied to the document whenever it changes. main.tsx has
   * already done this once before the first paint; this is the change made on
   * the settings screen, which turns every screen at once.
   */
  useEffect(() => applyLang(t.lang), [t.lang]);

  /*
   * The screen, read out of the history entry the app is sitting on.
   *
   * Not simply "home": the drawer's website entries are real navigations away,
   * and coming back from one rebuilds this page from scratch. Reading the entry
   * is what returns somebody to the tab they left instead of to the front door.
   *
   * The launch entry names no screen, and is the one chosen under Settings →
   * Start screen: home, or the rate board. Read when it is needed rather than
   * held, so going back to the launch entry after changing it lands on the new
   * choice — and back from there still closes the app, as it always has.
   */
  const [screen, setScreen] = useState<Screen>(() => ({
    view: viewFromHistory(window.history.state, startView(getSettings().start)),
    dir: null,
  }));
  const view = screen.view;
  const setView = (next: View) => setScreen((from) => arrive(from, next));

  /*
   * The drawer is a history entry rather than a piece of state, so Android's
   * back button closes it — which is the only thing a back press can mean with
   * a drawer open over the screen. Read from history on mount for the same
   * reason the view is: a tap on "Our story" leaves the app with the drawer
   * open, and coming back should find it where it was left.
   */
  const [drawer, setDrawer] = useState(() => drawerFromHistory(window.history.state));

  /*
   * A collection chosen on the front door, handed to the Shop tab.
   *
   * Held here rather than in PiecesScreen because the screen is unmounted
   * whenever it is not the one on show, and a filter that survives the
   * journey has to be kept above it. Cleared by a tap on the Shop tab, so the
   * tab always means the whole catalogue.
   */
  const [collection, setCollection] = useState<string | null>(null);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const next = viewFromHistory(event.state, startView(getSettings().start));
      setScreen((from) => arrive(from, next));
      setDrawer(drawerFromHistory(event.state));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /**
   * Going to a screen, and leaving a way back to this one.
   *
   * Pushed rather than replaced, which is the whole point: four tabs deep,
   * four back presses walk out the way somebody came in, and only the screen
   * they started on leaves the app.
   */
  const go = (next: View) => {
    if (next === view) return;
    window.history.pushState({ view: next }, "");
    setView(next);
  };

  /**
   * The whole catalogue, with nothing filtered.
   *
   * Every route that offers the catalogue rather than one collection comes
   * through here, and there are four of them: the Shop tab, the front door's
   * own invitation to look, the "see all" above the collections, and "See the
   * pieces" on an empty Saved screen — which is offered there beside the
   * website as the app's own whole catalogue, not as a corner of it.
   *
   * It is a function rather than four copies of two statements because the
   * three that were `go("pieces")` on its own were a silent bug: a collection
   * picked on the front door survives in this state until something clears
   * it, so those buttons offered the whole shop and delivered whatever was
   * last filtered. Nobody reports that. They just stop believing the button.
   *
   * Clearing the value is enough on its own only because PiecesScreen is
   * keyed on it: that screen owns the filter once it is built, so the key is
   * what builds it again.
   */
  const showAllPieces = () => {
    setCollection(null);
    go("pieces");
  };

  /**
   * The drawer, opened and closed through history.
   *
   * The entry names the screen it was opened over, so `viewFromHistory` reads
   * it as that screen and nothing underneath moves. Closing is a back press
   * whichever way it was asked for — the cross, the scrim, or Android's own
   * button — so the three cannot disagree about what is open.
   *
   * Pushed in the handler and not in an effect: an effect runs twice under
   * StrictMode and the unwinding half would pop the entry as it was pushed.
   * The same reasoning as a piece opened over the grid in PiecesScreen.
   */
  const openDrawer = () => {
    window.history.pushState({ view, drawer: true }, "");
    setDrawer(true);
  };

  const closeDrawer = () => {
    if (drawer) window.history.back();
  };

  /**
   * A screen reached from the drawer.
   *
   * Replaced, not pushed, so the drawer's own entry becomes the destination
   * rather than sitting behind it. Pushing would mean a back press from the
   * calculator reopened the drawer over the screen somebody had already left,
   * which is a step backwards into a menu rather than out of one.
   */
  const goFromDrawer = (next: View) => {
    window.history.replaceState({ view: next }, "");
    setDrawer(false);
    setView(next);
  };

  /*
   * A new screen starts at its top.
   *
   * The screens are one document under one scroller, so arriving at a tab
   * inherited wherever the last one had been scrolled to. Reading the rate
   * board to the foot and tapping Shop landed somebody halfway down the
   * grid, under a blank page-end, with no sign that anything was above them —
   * it read as a broken screen rather than as a scroll position.
   *
   * On the view, not inside the handler, so a back press is answered the same
   * way a tab tap is. The screens are short enough that restoring a position
   * on the way back would buy less than the confusion it costs.
   *
   * "instant" spelled out, because the site sets `scroll-behavior: smooth` on
   * html and that is what a bare scrollTo would inherit: a tab tap would scrub
   * the whole height of the screen you just left and then the whole height of
   * the one you arrived at, in front of somebody who asked to be somewhere
   * else. Arriving is not a journey.
   */
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      /*
       * WebView below 97 does not know the "instant" enum, and WebIDL rejects
       * an unknown enum rather than ignoring it: this throws there. It would
       * take the app with it — this effect runs on mount, and there is no
       * error boundary above it to catch anything, so the first screen would
       * be a blank one on every launch. minSdkVersion is 24, so those devices
       * are a supported target even though a WebView updated any time since
       * 2022 is fine.
       *
       * The fallback clears the inherited smooth scroll for the length of one
       * jump rather than animating it, so the old WebView arrives the same
       * way the new one does. Restoring the previous value hands the property
       * back to the stylesheet.
       */
      const root = document.documentElement;
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(0, 0);
      root.style.scrollBehavior = previous;
    }
  }, [view]);

  /**
   * The tab you are already on, tapped again: back to the top.
   *
   * What every phone does, and the only way out of a long screen that does not
   * involve a dozen thumb strokes — the rate board and the catalogue are both
   * taller than a few screens.
   *
   * Smooth here, unlike the arrival above, and for the opposite reason: the
   * content is not changing, so the scroll is the whole of what happened and
   * seeing it is what says the tap was understood. The site turns this off
   * for anyone who has asked for reduced motion, through the html rule.
   */
  const onTab = (next: View) => {
    /*
     * The Shop tab is the whole catalogue, the same as every other route in
     * `showAllPieces`. Cleared here rather than through that function because
     * this is also the one route that can already be on the screen: tapping
     * Shop while standing in a filtered catalogue has to drop the filter, and
     * `go` would refuse the navigation that otherwise does it.
     */
    if (next === "pieces") setCollection(null);

    if (next === view) {
      window.scrollTo({ top: 0 });
      return;
    }
    go(next);
  };

  /*
   * Where the lozenge is, measured off the rail rather than worked out --
   * see @/lib/sliding-pill, which four other controls share with it.
   * Five equal cells makes the offset a fifth of the rail times the index,
   * which is true and useless: in Urdu the row runs the other way.
   *
   * Nothing lit is a real answer here. The calculator, the shop's address
   * and the settings all come out of the drawer, and the bar is honest about
   * that: no tab carries the lozenge, because none of the five is where you
   * are standing.
   */
  const { railRef, pillStyle } = useSlidingPill(`${view}:${t.lang}`);

  /*
   * One snapshot, three screens. The front door, the board and the calculator
   * must never show different figures, and fetching twice is how that starts.
   */
  const rates = useCached(RATES_KEY, fetchRateSnapshot);

  return (
    <div className="app-canvas flex min-h-screen flex-col">
      {/*
        Nothing on screen: the token housekeeping rate alerts need on launch,
        and somewhere for a tapped notification to land. It belongs in the
        shell because the app opens here, on its own screens, and never on the
        website where the same work was already being done.
      */}
      <PushHousekeeping
        showRates={() => go("rate")}
        showPieces={showAllPieces}
        showPortfolio={() => go("portfolio")}
      />

      {/*
        The long-press shortcuts on the app's icon. With the drawer open the
        move replaces the drawer's entry, the way a drawer row does, so back
        does not reopen a menu nobody asked for; the Shop shortcut is the
        whole catalogue, like every other way into it.
      */}
      <ShortcutHousekeeping
        show={(next) => {
          if (next === "pieces") setCollection(null);
          if (drawer) goFromDrawer(next);
          else go(next);
        }}
      />

      {/*
        The Play review card, asked for once: on the third separate look at
        the rate. A board on screen is what makes it a look, so the empty and
        loading states of the rate screen count for nothing.
      */}
      <ReviewPrompt onRates={view === "rate"} hasBoard={Boolean(rates.data)} />

      {/*
        The header stays.

        It used to scroll away with the screen, which on the two screens worth
        scrolling — the board and the catalogue — meant the menu left the app
        somewhere above the page and the only way back to it was a flick to the
        top. The one control in the corner has to be where a thumb last saw it.

        Sticky rather than fixed, so it still occupies its own height and
        nothing has to be padded to clear it.

        In the shop's green since the colour theme, which is the status bar's
        own colour carried down into the app: the green runs out to teal, the
        gem aurora drifts behind the name, and a seam of the four gems flows
        along its foot. `app-header` and `aurora` in index.css.
      */}
      <header
        className={cn(
          "sticky top-0 z-30 flex items-center gap-3 overflow-hidden px-4 py-3",
          "aurora app-header",
        )}
      >
        {/*
          The way to everything else. Saved used to be a heart in this corner
          and the website a button beside it; the first is a tab now and the
          second is in the drawer. The cart has the other corner.
        */}
        <button
          type="button"
          onClick={openDrawer}
          aria-label={t("shell.openMenu")}
          aria-expanded={drawer}
          className={cn(
            /*
             * 44px square. Android asks for 48dp and WCAG for 44, and this one
             * sits in the corner a thumb reaches across the screen for.
             */
            "tap -ms-1.5 inline-grid h-11 w-11 shrink-0 place-items-center rounded-full",
            "text-ivory active:bg-white/15",
          )}
        >
          <Menu className="h-5 w-5" aria-hidden />
        </button>

        {/*
          The full name, set the way it is on the shopfront and on a bill:
          AL-MADINA over JEWELLERS, the second line smaller and wider. On one
          line at 375px it would take two thirds of the header; the stacked
          lockup says the whole name in the width of half of it.
        */}
        <p className="font-display text-ivory uppercase">
          <span className="block text-lg leading-none tracking-[0.2em]">{t("brand.top")}</span>
          <span className="mt-1 block text-[9px] leading-none tracking-[0.42em] text-gold-light">
            {t("brand.bottom")}
          </span>
        </p>

        <CartButton />
      </header>

      {/*
        Around the screens and nothing else. Every rupee figure the app prints
        is inside this, and the header, the bar and the drawer print none.
      */}
      <MoneyProvider>
        {/*
          Keyed on the view, which is the whole of the arrival animation.

          Only one screen is ever mounted under here, so the key costs no
          extra work — React was already throwing the old subtree away. What
          it buys is a changed key on the element the animation is declared
          on, which is what makes the browser run it again; without it the
          animation would play once, on launch, and never afterwards.

          The screens themselves know nothing about this. See `screen-in` in
          index.css for what it does; data-dir is the side a tab's screen
          comes in from, and the screen's own blocks then rise in turn.
        */}
        <main key={view} data-dir={screen.dir ?? undefined} className="screen-in flex-1">
          {view === "home" && (
            <HomeScreen
              rates={rates}
              showRates={() => go("rate")}
              showPieces={showAllPieces}
              showCollection={(category) => {
                setCollection(category);
                go("pieces");
              }}
            />
          )}
          {view === "rate" && <RateScreen rates={rates} />}
          {/*
          Keyed on the collection, which is what makes a tap on the Shop tab
          mean the whole catalogue. The chosen collection is PiecesScreen's
          opening state and that screen owns the filter from then on, so
          clearing the value here changes nothing a customer can see until the
          screen is built again — the key is what rebuilds it. Tapping Shop
          while nothing is filtered leaves the key alone, so that tap stays
          what it was: a scroll back to the top.
        */}
          {view === "pieces" && <PiecesScreen key={collection ?? "all"} collection={collection} />}
          {view === "calculator" && (
            <CalculatorScreen rates={rates} showZakat={() => go("zakat")} />
          )}
          {view === "zakat" && <ZakatScreen rates={rates} />}
          {view === "saved" && <SavedScreen showPieces={showAllPieces} />}
          {view === "store" && <StoreScreen />}
          {view === "custom" && <CustomOrderScreen />}
          {view === "appointment" && <AppointmentScreen />}
          {/*
            The customer's own ledger.

            Deliberately not wrapped in Approx the way a price is. A price said
            again in pounds is a help to somebody sending money home; a debt
            said again in pounds is a second figure next to the only one that
            can be settled at the counter, and the shop does not keep accounts
            in anything but rupees.
          */}
          {view === "account" && <AccountScreen />}
          {/*
            My Gold Portfolio. Given the same snapshot as the board and the
            calculator, so the value it shows is at the figures on the Rates tab.
          */}
          {view === "portfolio" && <PortfolioScreen rates={rates} />}
          {/*
          Both of these offer a way to the shop's address rather than
          reprinting it. Going by `go` and not `goFromDrawer`: the drawer has
          closed by now, so this is an ordinary move between screens and back
          should return to the one the customer came from.
        */}
          {view === "story" && (
            <StoryScreen showStore={() => go("store")} showFounder={() => go("founder")} />
          )}
          {view === "founder" && <FounderScreen />}
          {view === "contact" && <ContactScreen showStore={() => go("store")} />}
          {view === "settings" && <SettingsScreen rates={rates} />}
        </main>
      </MoneyProvider>

      {/*
        The bar, which is the one piece of the app that is on every screen.

        It was an ivory strip with a hairline over it, lying across the bottom
        of the page like a shelf, and the only sign of where you were standing
        was that one of five icons had gone from grey to gold -- a colour
        change, at ten pixels, read at arm's length in a bazaar.

        It is a floating rail now, clear of all three edges, with the screen
        visible and softened behind it, and the tab you are on carried under a
        champagne lozenge that travels to it. The lozenge is the part that
        answers the question. Every Android phone in the shop's hands answers
        it with a shape, and there is nothing to gain by answering it with a
        glow instead: the shape says it before the colour does, and it says it
        to somebody who cannot tell the shop's two golds apart. The glass and
        the glow sit on top of that, never in place of it.

        Sticky rather than fixed, the way the header is, so the rail keeps its
        own height in the flow and no screen has to be padded to clear it --
        and the page passes behind it rather than stopping at a line, which is
        what there is for the blur to do. `glass-rail` and `tab-pill` in
        index.css carry what the blur costs and the three numbers it was
        settled at.

        Each tab is still a whole grid cell, so every tap target is a fifth of
        the rail wide and the full height of it. The lozenge is something to
        look at, not the thing to hit.
      */}
      <nav aria-label={t("shell.sections")} className="sticky bottom-0 z-30 px-3 pt-1.5 pb-2.5">
        {/*
          data-tab says which gem the lozenge wears: each of the five has its
          own, and the colour travels with it (index.css, "The bar's five gems").
        */}
        <div
          ref={railRef}
          data-tab={view}
          className="glass-rail relative grid grid-cols-5 rounded-full p-1"
        >
          {/*
            One element, moved, rather than five backgrounds switched on and
            off: five cannot be made to travel, and the travel is what a thumb
            that has just hit Shop watches arrive where it was sent.
          */}
          {pillStyle && (
            <span
              aria-hidden
              className="tab-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-full"
              style={pillStyle}
            />
          )}

          {TABS.map(({ id, label, icon: Icon }) => {
            const here = view === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => onTab(id)}
                /* What the rail measures the lozenge against. */
                data-here={here}
                /* And which gem this tab's icon is tinted with. */
                data-tab={id}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "tap relative z-10 flex flex-col items-center gap-1 px-1 py-1.5",
                  "text-[10px] leading-none font-semibold tracking-widest uppercase",
                  here ? "tab-here" : "text-warmgrey",
                )}
              >
                {/* The Saved heart fills while you are looking at what it holds,
                    the way it does on every tile in the catalogue. */}
                <Icon
                  className={cn("h-[22px] w-[22px]", id === "saved" && here && "fill-current")}
                  aria-hidden
                />
                {t(label)}
              </button>
            );
          })}
        </div>
      </nav>

      {drawer && <SideDrawer onClose={closeDrawer} onView={goFromDrawer} />}
    </div>
  );
}

/**
 * The cart, with how many pieces are in it, in the corner the website's
 * header keeps it.
 *
 * It opens the website's cart page, which reads the same list: a piece added
 * on the piece sheet used to have no way back to it once the sheet was shut,
 * short of finding the piece again.
 */
function CartButton() {
  const { count } = useCart();
  const t = useT();

  return (
    <button
      type="button"
      onClick={() => openShop("/cart")}
      aria-label={
        count === 0
          ? t("shell.cart")
          : t(count === 1 ? "shell.cartCountOne" : "shell.cartCount", { n: count })
      }
      className="tap relative ms-auto -me-1.5 inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-ivory active:bg-white/15"
    >
      <ShoppingBag className="h-5 w-5" aria-hidden />
      {count > 0 && (
        <span className="nums absolute end-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[11px] leading-none font-semibold text-primary-deep">
          {count}
        </span>
      )}
    </button>
  );
}
