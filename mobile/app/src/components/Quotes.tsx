import { Star } from "lucide-react";

import { fetchFeaturedReviews, type FeaturedReview } from "@/lib/reviews";
import { useSharedT } from "@/lib/strings/shared";
import { cn } from "@/lib/utils";

import { QUOTES_KEY, useCached } from "../lib/cache";

/** Longest quote shown whole; a longer one is cut at a word. */
const MAX_QUOTE = 200;

const STARS = 5;

/**
 * What customers have said, on the home screen.
 *
 * The same reviews the website quotes — written by a customer, approved by the
 * shop, four stars or better. Nothing here is written by anybody at the shop
 * and nothing is invented: with none approved, the section does not appear at
 * all rather than filling the space with something made up.
 *
 * Kept on the phone like every other screen's data, so a customer standing in
 * the bazaar with no signal still opens on the quotes they saw last time.
 *
 * No link out. The website puts each quote under the piece it is about and
 * lets you tap through; the app has no way to open one piece from here, and a
 * card that looks tappable and is not is worse than a card that does not. The
 * piece is named in words instead.
 */
export function Quotes() {
  const quotes = useCached<FeaturedReview[]>(QUOTES_KEY, () => fetchFeaturedReviews(3));
  const s = useSharedT();

  const reviews = quotes.data ?? [];
  if (reviews.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="font-display text-lg text-primary">{s("review.inTheirWords")}</h2>

      {/*
        A rail, like the collections above it. Three quotes stacked is most of
        a screen; across, it is one gesture, and the card cut off at the edge
        is what says there is another. A single quote still sits in the rail
        rather than in a special case — it simply has nothing to scroll to.
      */}
      <ul className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1">
        {reviews.map((review) => (
          <li key={review.id} className="w-[82%] max-w-[320px] shrink-0 snap-start">
            <Quote review={review} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Quote({ review }: { review: FeaturedReview }) {
  const s = useSharedT();

  return (
    <figure className="card-lift-sm flex h-full flex-col rounded-xl border border-gold/15 bg-white px-4 py-4">
      {/*
        The rating in a span of its own, not in an aria-label: a <p> is a
        paragraph, and ARIA forbids naming that role, so the label would be
        free to go unread. sr-only takes the span out of flow, so the row of
        stars is a row of stars.
      */}
      <p className="flex gap-1">
        <span className="sr-only">{s("review.rated", { n: review.rating })}</span>
        {Array.from({ length: STARS }).map((_, i) => (
          <Star
            key={i}
            className={cn(
              "h-3.5 w-3.5",
              i < review.rating ? "fill-primary text-primary" : "text-primary/30",
            )}
            strokeWidth={1.5}
            aria-hidden
          />
        ))}
      </p>

      {/*
        dir="auto", so an English review inside an Urdu screen keeps its own
        direction and its quotation marks stay at its two ends. Without it the
        marks take the screen's direction and the opening one lands after the
        last word.
      */}
      <blockquote
        dir="auto"
        className="mt-3 font-display text-[15px] leading-relaxed font-light text-primary italic"
      >
        “{shorten(review.body)}”
      </blockquote>

      {/*
        mt-auto, so the attributions of two cards of different lengths sit on
        the same line. The rail stretches every card to the tallest.
      */}
      <figcaption className="mt-auto pt-4 text-[10px] tracking-widest text-warmgrey uppercase">
        {review.name}
        {review.city ? ` · ${review.city}` : ""}
        {review.verified_purchase ? s("review.verified") : ""}
      </figcaption>

      {review.product ? (
        <p className="mt-1 text-[11px] leading-snug text-ink">
          {s("review.on")}
          {review.product.name}
        </p>
      ) : null}
    </figure>
  );
}

/** The quote, cut at a word if it is long enough to take over the rail. */
function shorten(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= MAX_QUOTE) return clean;
  const slice = clean.slice(0, MAX_QUOTE);
  return `${slice.slice(0, slice.lastIndexOf(" ")).replace(/[,.;:]$/, "")}…`;
}
