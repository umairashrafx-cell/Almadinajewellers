import { Eye, GitCompareArrows, Heart } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Product } from "@/data/products";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { QuickView } from "@/components/product/QuickView";
import { useCompare } from "@/hooks/use-compare";
import { useWishlist } from "@/hooks/use-wishlist";
import { CARD_SIZES, CARD_WIDTHS, responsiveImage } from "@/lib/images";
import { formatGrams, formatPKR, productEnquiryLink, similarPieceLink } from "@/lib/site";
import { listedWeightG } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/strings/site";

/**
 * Reusable product card.
 * Square image with a cross-fading second image, karat + status badges,
 * weight/stone spec line, price, and ONE hover action: Enquire.
 * The image and name link through to the product page; the badges, the three
 * corner controls and Enquire sit outside that link so no anchor is nested in
 * another.
 *
 * The corner controls are a row, under the badge line on the end side: save,
 * look, compare. Each is forty-four pixels square so a thumb can hit one
 * without hitting its neighbour. A column was the first try and does not fit
 * — the third button lands behind the Enquire bar that slides up over the
 * bottom of the photograph on hover.
 */
const corner =
  "grid h-11 w-11 place-items-center rounded-full bg-ivory/90 shadow-[var(--shadow-soft)] transition-colors hover:bg-ivory";

export function ProductCard({ product }: { product: Product }) {
  const { has, toggle } = useWishlist();
  const compare = useCompare();
  const wished = has(product.sku);
  const comparing = compare.has(product.sku);
  const t = useT();
  /*
   * A sold piece stays in the grid as a picture of what the workshop makes,
   * but it is not for sale: no price, no Sale or New badge, and the hover
   * action asks for something like it rather than enquiring about it.
   */
  const sold = Boolean(product.soldAt);
  const onSale = !sold && typeof product.salePricePkr === "number";
  const alternate = product.images[1] && product.images[1] !== product.images[0];

  return (
    <article className="piece-card group flex h-full flex-col">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <Link
          to="/products/$slug"
          params={{ slug: product.slug }}
          className="block h-full w-full"
          aria-label={product.name}
        >
          <img
            {...responsiveImage(product.images[0] ?? "", CARD_WIDTHS, CARD_SIZES)}
            alt={product.name}
            loading="lazy"
            decoding="async"
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-0",
              // Quieter than the stock around it, so the eye lands on what can
              // still be had — but still the piece, not a grey box.
              sold && "saturate-50",
            )}
          />
          {/*
            The second view only appears on hover, so it is only rendered where
            hovering is possible. On a phone it was downloaded for every card and
            never seen; hidden with display:none, a lazy image is not fetched.
          */}
          {alternate ? (
            <img
              {...responsiveImage(product.images[1] ?? "", CARD_WIDTHS, CARD_SIZES)}
              alt={t("card.alt", { name: product.name })}
              loading="lazy"
              decoding="async"
              aria-hidden="true"
              className="absolute inset-0 hidden h-full w-full object-cover opacity-0 transition-all duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-100 [@media(hover:hover)]:block"
            />
          ) : null}
        </Link>

        {/* Karat badge */}
        <span className="pointer-events-none absolute start-0 top-0 bg-primary/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-ivory">
          {product.karat}
        </span>

        {/* Sold / Sale / New badge — Sold outranks the other two. */}
        {sold ? (
          <span className="pointer-events-none absolute end-0 top-0 bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-ivory">
            {t("card.sold")}
          </span>
        ) : (
          (product.isNew || onSale) && (
            <span
              className={cn(
                "pointer-events-none absolute end-0 top-0 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-ivory",
                onSale ? "bg-rose" : "bg-gold text-primary",
              )}
            >
              {onSale ? t("card.sale") : t("card.new")}
            </span>
          )
        )}

        {/*
          Wishlist.

          Shown outright where there is no hover to reveal it with. It used to
          be opacity-0 until the card was hovered, which on a phone meant an
          invisible button sitting on every product photograph: measured on a
          touch viewport it was opacity 0 with pointer-events auto, and a tap
          at its centre reached it. So a thumb brushing the top-right of a
          picture silently saved the piece, and there was no visible way to
          save one on purpose. The one place the card's only wishlist control
          could not be seen was the one place it could be touched.

          Forty-four pixels square rather than thirty-six, which also puts it
          over the badge-free corner of the image properly.
        */}
        <div className="absolute end-2 top-9 flex items-center gap-1.5 transition-opacity duration-300 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
          <button
            type="button"
            onClick={() => toggle(product.sku)}
            aria-label={
              wished
                ? t("card.unsave", { name: product.name })
                : t("card.save", { name: product.name })
            }
            aria-pressed={wished}
            className={corner}
          >
            <Heart
              className={cn("h-5 w-5", wished ? "fill-rose text-rose" : "text-primary")}
              strokeWidth={1.4}
            />
          </button>

          {/* A look at the piece without leaving the grid. */}
          <Dialog>
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label={t("card.quickView", { name: product.name })}
                className={corner}
              >
                <Eye className="h-5 w-5 text-primary" strokeWidth={1.4} />
              </button>
            </DialogTrigger>
            <QuickView product={product} />
          </Dialog>

          {/*
            Compare. A full list refuses a fifth piece, so the button says so
            rather than going dead with no reason given -- see lib/compare.
          */}
          <button
            type="button"
            onClick={() => compare.toggle(product)}
            disabled={!comparing && compare.full}
            aria-label={
              comparing
                ? t("card.uncompare", { name: product.name })
                : compare.full
                  ? t("card.compareFull", { n: String(compare.max) })
                  : t("card.compare", { name: product.name })
            }
            aria-pressed={comparing}
            className={cn(corner, "disabled:opacity-45")}
          >
            <GitCompareArrows
              className={cn("h-5 w-5", comparing ? "text-gold-deep" : "text-primary")}
              strokeWidth={1.4}
            />
          </button>
        </div>

        {/* Single hover action */}
        <a
          href={
            sold
              ? similarPieceLink(product.name, product.sku)
              : productEnquiryLink(product.name, product.sku)
          }
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-x-0 bottom-0 translate-y-full bg-gold py-3.5 text-center text-[11px] font-semibold uppercase tracking-widest text-primary transition-transform duration-300 ease-out focus-visible:translate-y-0 group-hover:translate-y-0"
        >
          {sold ? t("card.similar") : t("card.enquire")}
        </a>
      </div>

      {/*
        The caption, as a column that fills whatever height the row settles on.

        The name is held to two lines whether or not it needs them, and the
        price is pushed to the bottom. A row of cards used to sit on as many
        baselines as it had one-line and two-line names, so four pieces of
        jewellery at the same price looked like four different kinds of thing.
        Now the grid reads across: names here, weights here, prices here.
      */}
      <div className="flex flex-1 flex-col px-4 pb-5 pt-4">
        <h3 className="clamp-3 min-h-[4.125rem] font-display text-base font-normal leading-snug tracking-wide text-primary sm:clamp-2 sm:min-h-[3.1rem] sm:text-lg">
          <Link
            to="/products/$slug"
            params={{ slug: product.slug }}
            className="transition-colors hover:text-gold-deep"
          >
            {product.name}
          </Link>
        </h3>
        <p className="nums mt-1 text-xs text-warmgrey">
          <bdi>
            {formatGrams(listedWeightG(product))} · {product.stones}
          </bdi>
        </p>
        <div className="mt-4 flex-1" />
        <div className="hairline" />
        {sold ? (
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
            {t("card.sold")}
          </p>
        ) : (
          <p className="nums mt-3 flex items-baseline gap-2 text-[15px] font-semibold text-ink">
            {formatPKR(product.salePricePkr ?? product.pricePkr)}
            {onSale && (
              <span className="text-xs font-normal text-warmgrey line-through">
                {formatPKR(product.pricePkr)}
              </span>
            )}
          </p>
        )}
      </div>
    </article>
  );
}
