import { ArrowRight, ChevronRight } from "lucide-react";
import { useMemo } from "react";

import heroImage from "@/assets/hero-bridal.webp";
import type { Product } from "@/data/products";
import { fetchAllProducts } from "@/lib/catalogue";
import { formatRateStamp, rateFor, type RateSnapshot } from "@/lib/rates";
import { SITE, formatPKR } from "@/lib/site";
import { cn } from "@/lib/utils";

import { AppButton } from "../components/AppButton";
import { DailyAyat } from "../components/DailyAyat";
import { Quotes } from "../components/Quotes";
import { Approx } from "../components/Money";
import { PIECES_KEY, useCached, type Cached } from "../lib/cache";
import { categoryLabel } from "@/lib/strings/page-copy";
import { useSharedT } from "@/lib/strings/shared";

import { useT } from "../lib/strings";

/**
 * The front door.
 *
 * Until now the app opened on the rate board, which is right for the customer
 * who taps the icon on the way to the bazaar and wrong for the one who has
 * just installed it. This screen answers both, in the order the shop asked
 * for: today's ayat, today's figure, what is in the cases, and the shopfront
 * last, carrying the one button that leads further in.
 *
 * The photograph used to open the screen and now closes it. That is the shop's
 * call and it reads better than it sounds: the verse is what he wants a
 * customer to meet first, the rate is what they came for, and a grand
 * photograph above both was pushing the figure off a small screen. Ending on
 * it turns it from a banner into an invitation — the last thing on the screen
 * is a way further in rather than a claim.
 *
 * There is no trust strip any more. Four promises — hallmarked gold, certified
 * silver, lifetime buy-back, insured delivery — used to sit at the foot as a
 * grid of cards; they were shrunk to chips and then dropped, on the shop's
 * instruction, because the screen had become a stack of blocks with the rate
 * buried in it. Nothing was lost: all four are still on the website in
 * src/components/home/TrustStrip.tsx, which the Shop button opens in the same
 * WebView. Ask the shop before putting them back here.
 *
 * The rate snapshot is the shell's, shared with the board and the calculator
 * so the three can never disagree, and the collections are read off the
 * catalogue the Shop tab has already kept on the phone. The customer quotes
 * are the one thing this screen fetches for itself, and they are kept on the
 * phone the same way. Opening the app in a basement therefore paints a
 * complete home screen out of what the phone remembers.
 *
 * Every figure and every photograph on it comes from the shop's own data. The
 * one thing written by hand is the headline — and the ayat, which was not
 * written by anybody here at all: lib/ayat.ts says where its text comes from
 * and how it is checked.
 */
type Props = {
  rates: Cached<RateSnapshot>;
  showRates: () => void;
  showPieces: () => void;
  showCollection: (category: string) => void;
};

export function HomeScreen({ rates, showRates, showPieces, showCollection }: Props) {
  const pieces = useCached<Product[]>(PIECES_KEY, fetchAllProducts);

  return (
    <div className="px-4 pt-5 pb-10">
      <DailyAyat />
      <TodaysRate rates={rates} onOpen={showRates} />
      <Collections pieces={pieces} onOpen={showCollection} onAll={showPieces} />
      <Quotes />
      <Hero onExplore={showPieces} />
    </div>
  );
}

/**
 * The shop, photographed.
 *
 * One of the website's own hero photographs under the house green, which is
 * what makes this read as a shopfront rather than as a banner: the gradient is
 * heavy enough at the foot for the type to sit on the image instead of in a box
 * over it, and the image is the only thing on the screen allowed to be that
 * large.
 */
function Hero({ onExplore }: { onExplore: () => void }) {
  const t = useT();
  const s = useSharedT();
  return (
    <section className="card-lift relative mt-8 overflow-hidden rounded-2xl bg-primary">
      <img
        src={heroImage}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover opacity-85"
      />
      {/*
        Two stops rather than a flat wash: the top keeps enough of the
        photograph to be a photograph, and the foot goes dark enough that the
        headline needs no plate behind it.
      */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-primary via-primary/75 to-primary/5"
      />

      <div className="relative px-5 pt-28 pb-6">
        <p className="text-[10px] font-semibold tracking-[0.3em] text-gold uppercase">
          {t("home.since", { year: SITE.founded })}
        </p>
        <h1 className="font-display mt-3 text-3xl leading-tight text-ivory">
          {t("home.heroTop")}
          <br />
          {t("home.heroBottom")}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ivory/75">{s("shop.tagline")}.</p>

        <AppButton variant="gold" onClick={onExplore} className="mt-6">
          {t("home.explore")}
          <ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
        </AppButton>
      </div>
    </section>
  );
}

/**
 * Today's jewellery rate, and a way to the rest of the board.
 *
 * 22K per tola and nothing else. The board carries four metals, three karats
 * and a buying column, and reprinting any of that here would be a second rate
 * table for a customer to compare against the first. This is the one figure the
 * shop is asked for on the phone, with the shop's own publishing stamp under it
 * so a kept figure is never read as a live one.
 */
function TodaysRate({ rates, onOpen }: { rates: Cached<RateSnapshot>; onOpen: () => void }) {
  const snapshot = rates.data;
  const jewellery = rateFor(snapshot, "22K");
  const t = useT();

  return (
    <section className="card-lift mt-5 overflow-hidden rounded-2xl border border-gold/25 bg-white">
      {/*
        The figure, at last the size of the question it answers.

        It was set at text-2xl — the same size as a screen heading, two steps
        under the photograph's headline at the foot of this screen, and a third
        of the height of the verse above it. The one thing anybody opens this
        app for was the fourth-largest thing on its front door.

        It is 40px now and it owns a full-width line of its own, which is what
        the size costs: at 375 points, "Rs. 364,000" in the display face is
        about 240 of the 275 points inside this card, so nothing may stand
        beside it. The staleness pill therefore moves up onto the label's line,
        where it was always a better fit — it qualifies the figure, and a
        caption belongs over a thing rather than beside it.

        The champagne wash is the only decoration, and it is doing a job: it
        separates the figure's half of the card from the stamp and the way on
        underneath, so the eye finds the number without being led to it.
      */}
      <div className="bg-gradient-to-b from-champagne/45 to-transparent px-5 pt-5 pb-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-warmgrey uppercase">
            {t("home.todaysRate")}
          </p>

          {/*
            Kept is not Live, and until now it was wearing Live's clothes:
            both states printed gold on champagne, so a figure three days old
            announced itself with exactly the confidence of this morning's.
            The word was the only difference, at ten pixels, on the screen
            where somebody is least likely to read it.
          */}
          {jewellery ? (
            <span
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-widest uppercase",
                rates.stale ? "border border-gold/30 text-warmgrey" : "bg-gold text-primary",
              )}
            >
              {rates.stale ? t("home.kept") : t("home.live")}
            </span>
          ) : null}
        </div>

        <p className="font-display nums mt-3 text-[40px] leading-none text-primary">
          {jewellery ? formatPKR(jewellery.perTola) : "—"}
        </p>

        <p className="mt-2.5 text-xs text-warmgrey">{t("home.perTola")}</p>
        {jewellery ? <Approx pkr={jewellery.perTola} className="mt-1 text-xs" /> : null}
      </div>

      {/*
        The stamp, not a guess at one. An empty cache says so rather than
        printing a date under a dash, because a date with no figure beside it
        reads as a figure that failed to load for a moment.
      */}
      <p className="border-t border-gold/15 px-5 py-3 text-[11px] leading-relaxed text-warmgrey">
        {snapshot
          ? t("home.published", { when: formatRateStamp(snapshot, t.lang) })
          : t("home.notYet")}
      </p>

      {/*
        The way to the rest of the board, as a row rather than as a line of
        small gold capitals. It was a 16px-tall target hanging in the middle
        of a card's padding; it is the full width of the card and 48 tall now,
        which is what a thumb is looking for and what Android asks for.
      */}
      <button
        type="button"
        onClick={onOpen}
        className="tap-flat flex w-full items-center justify-between gap-2 border-t border-gold/15 px-5 py-4 text-start text-xs font-semibold tracking-wide text-gold-deep uppercase active:bg-champagne/30"
      >
        {t("home.fullBoard")}
        <ChevronRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden />
      </button>
    </section>
  );
}

/**
 * What is in the cases, by collection.
 *
 * Built from the catalogue rather than from a list written here, which is the
 * difference between a shortcut that is always right and one that has to be
 * remembered when the shop adds a collection. The name, the count and the
 * photograph are all the collection's own — the photograph being the first
 * piece filed under it, because a collection with pieces in it always has one
 * and a hand-picked tile image would be another thing to keep up to date.
 *
 * Nothing is rendered at all until the catalogue has reached the phone. A row
 * of empty circles under a heading is worse than a screen that is simply
 * shorter on its first run.
 */
function Collections({
  pieces,
  onOpen,
  onAll,
}: {
  pieces: Cached<Product[]>;
  onOpen: (category: string) => void;
  onAll: () => void;
}) {
  const collections = useMemo(() => {
    const held = new Map<string, { name: string; image: string; count: number }>();
    for (const piece of pieces.data ?? []) {
      const seen = held.get(piece.category);
      if (seen) {
        seen.count += 1;
        continue;
      }
      held.set(piece.category, { name: piece.category, image: piece.images[0], count: 1 });
    }
    return [...held.values()];
  }, [pieces.data]);

  const t = useT();
  if (collections.length === 0) return null;

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg text-primary">{t("home.collections")}</h2>
        <button
          type="button"
          onClick={onAll}
          className="tap -me-2 rounded-full px-2 py-2 text-[11px] font-semibold tracking-widest text-gold-deep uppercase active:bg-champagne/40"
        >
          {t("home.seeAll")}
        </button>
      </div>

      {/*
        A rail rather than a grid. Nine collections in a grid is most of a
        screen of navigation before anything has been shown; across, it is one
        gesture, and the tile cut off at the edge is what says there is more.
      */}
      <ul className="no-scrollbar -mx-4 mt-4 flex gap-4 overflow-x-auto px-4 pb-1">
        {collections.map(({ name, image, count }) => (
          <li key={name} className="shrink-0">
            <button
              type="button"
              onClick={() => onOpen(name)}
              className="tap flex w-[84px] flex-col items-center gap-2 text-center"
            >
              <span className="card-lift-sm grid h-[84px] w-[84px] place-items-center overflow-hidden rounded-full border border-gold/20 bg-white">
                <img src={image} alt="" aria-hidden className="h-full w-full object-cover" />
              </span>
              {/*
                Two lines of room whether the name needs them or not, so
                "Lockets & Chains" does not push its own count half a line
                below every other count in the rail.
              */}
              <span className="flex min-h-[28px] items-start text-[11px] leading-tight font-semibold text-ink">
                {categoryLabel(name, t.lang)}
              </span>
              <span className="nums text-[10px] leading-none text-warmgrey">
                {t(count === 1 ? "home.piece" : "home.pieces", { n: count })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
