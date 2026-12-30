import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";

import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { fetchFeaturedReviews, type FeaturedReview } from "@/lib/reviews";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/strings/site";

/** Longest quote shown in full; longer reviews are cut at a word and link to the piece. */
const MAX_QUOTE = 220;

function shorten(text: string): { quote: string; cut: boolean } {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= MAX_QUOTE) return { quote: clean, cut: false };
  const slice = clean.slice(0, MAX_QUOTE);
  return { quote: `${slice.slice(0, slice.lastIndexOf(" ")).replace(/[,.;:]$/, "")}…`, cut: true };
}

/**
 * Real customer reviews, on the one warm band of the page.
 *
 * These used to be three quotes written into the code. Now they are the most
 * recent reviews customers left on the site and the shop approved, rated four
 * stars or more, each linked to the piece it is about. With none approved yet,
 * the section is not shown at all rather than filled with something invented.
 */
export function Testimonials({ initial }: { initial?: FeaturedReview[] | undefined }) {
  const { data: reviews } = useQuery({
    queryKey: ["reviews", "featured"],
    queryFn: () => fetchFeaturedReviews(3),
    staleTime: 10 * 60 * 1000,
    // From the homepage loader, so the quotes are in the document the server
    // sends. Without it this section rendered null on the server and only
    // appeared once the browser had run the query — which meant the only
    // words on the site a customer wrote were invisible to a crawler.
    initialData: initial,
  });

  const t = useT();
  if (!reviews || reviews.length === 0) return null;

  return (
    <section className="section-y bg-champagne/45">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading title={t("home.inTheirWords")} />
        <div
          className={cn(
            "mt-8 grid gap-10 lg:mt-12 lg:gap-14",
            reviews.length === 2 && "md:grid-cols-2",
            reviews.length >= 3 && "md:grid-cols-3",
          )}
        >
          {reviews.map((review) => (
            <ReviewQuote key={review.id} review={review} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ReviewQuote({ review }: { review: FeaturedReview }) {
  const { quote, cut } = shorten(review.body);
  const t = useT();

  return (
    <Reveal as="article" className="flex max-w-2xl flex-col">
      {/*
        The rating is spelled out in a span of its own rather than in an
        aria-label on this paragraph. A <p> maps to the `paragraph` role, and
        ARIA forbids naming that role — so a screen reader is free to drop the
        label and announce nothing at all where the stars are.
      */}
      <p className="flex gap-1">
        <span className="sr-only">{t("home.rated", { n: review.rating })}</span>
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={cn(
              "h-4 w-4",
              i < review.rating ? "fill-gold-deep text-gold-deep" : "text-primary/30",
            )}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        ))}
      </p>
      <blockquote className="mt-4 type-sub text-primary" dir="auto">
        “{quote}”
      </blockquote>
      <p className="mt-5 text-[15px] font-semibold text-ink">
        {review.name}
        {review.city ? <span className="font-normal text-ink/75">, {review.city}</span> : null}
      </p>
      {review.verified_purchase ? (
        <p className="mt-0.5 text-sm text-ink/75">{t("home.verified")}</p>
      ) : null}
      {review.product ? (
        <Link
          to="/products/$slug"
          params={{ slug: review.product.slug }}
          /* tap-44: the target reaches out and the page does not move. */
          className="tap-44 mt-2 self-start text-sm text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
        >
          {cut ? t("home.readFull") : t("home.on")}
          {review.product.name}
        </Link>
      ) : null}
    </Reveal>
  );
}
