import { Eye, GitCompareArrows, Heart } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Product } from "@/data/products";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { QuickView } from "@/components/product/QuickView";
import { SpecLine } from "@/components/product/SpecLine";
import { Skeleton } from "@/components/ui/skeleton";
import { useCompare } from "@/hooks/use-compare";
import { useWishlist } from "@/hooks/use-wishlist";
import { CARD_SIZES, CARD_WIDTHS, responsiveImage } from "@/lib/images";
import { formatPKR, productEnquiryLink, similarPieceLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/strings/site";

/**
 * Reusable product card: the photograph, then what the piece is and what it
 * costs, set straight on the page.
 *
 * The image and name link through to the product page; the badges, the three
 * corner controls and Enquire sit outside that link so no anchor is nested in
 * another. Each control is forty-four pixels square under a thumb and drawn a
 * little smaller than that, so the photograph is not covered by its own tools.
 */
const corner =
  "group/tool grid h-11 w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold-mid disabled:opacity-45";

const disc =
  "grid h-9 w-9 place-items-center rounded-full bg-ivory/90 text-primary shadow-[0_1px_4px_oklch(0.16_0.035_160/0.18)] transition-colors group-hover/tool:bg-ivory";

const badge = "rounded-full px-2.5 py-1 text-xs font-semibold leading-none";

/** Shown outright under a thumb; on a pointer, once the card is pointed at. */
const onHover =
  "transition-opacity duration-200 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0";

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
    <article className="group flex h-full flex-col">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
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
              "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none",
              alternate && "[@media(hover:hover)]:group-hover:opacity-0",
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
              className="absolute inset-0 hidden h-full w-full object-cover opacity-0 transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.03] group-hover:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:block"
            />
          ) : null}
        </Link>

        {/* Sold / Sale / New — Sold outranks the other two. The purity is with
            the weight below, where it can be read as part of the piece. */}
        {sold ? (
          <span
            className={cn(badge, "pointer-events-none absolute start-3 top-3 bg-ink text-ivory")}
          >
            {t("card.sold")}
          </span>
        ) : (
          (product.isNew || onSale) && (
            <span
              className={cn(
                badge,
                "pointer-events-none absolute start-3 top-3",
                onSale ? "bg-rose text-ivory" : "bg-ivory text-primary",
              )}
            >
              {onSale ? t("card.sale") : t("card.new")}
            </span>
          )
        )}

        {/* Saving is on the picture at every width: it was once invisible on a
            phone and still took taps, so a thumb saved pieces by accident. */}
        <button
          type="button"
          onClick={() => toggle(product.sku)}
          aria-label={
            wished
              ? t("card.unsave", { name: product.name })
              : t("card.save", { name: product.name })
          }
          aria-pressed={wished}
          className={cn(corner, "absolute end-1 top-1")}
        >
          <span className={disc}>
            <Heart
              className={cn(
                "h-[18px] w-[18px] transition-transform duration-200 group-active/tool:scale-90",
                wished && "fill-rose text-rose",
              )}
              strokeWidth={1.6}
            />
          </span>
        </button>

        <div className={cn("absolute end-1 top-12 flex flex-col", onHover)}>
          {/* A look at the piece without leaving the grid. */}
          <Dialog>
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label={t("card.quickView", { name: product.name })}
                className={corner}
              >
                <span className={disc}>
                  <Eye className="h-[18px] w-[18px]" strokeWidth={1.6} />
                </span>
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
            className={corner}
          >
            <span className={cn(disc, comparing && "bg-primary text-ivory")}>
              <GitCompareArrows className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </span>
          </button>
        </div>

        {/* Enquire: where a pointer can reveal it, or a keyboard reach it. */}
        <a
          href={
            sold
              ? similarPieceLink(product.name, product.sku)
              : productEnquiryLink(product.name, product.sku)
          }
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-x-3 bottom-3 grid h-11 translate-y-2 place-items-center rounded-action bg-gold text-sm font-semibold text-primary opacity-0 transition-[opacity,transform,background-color] duration-200 ease-out hover:bg-gold-light focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [@media(hover:none)]:hidden"
        >
          {sold ? t("card.similar") : t("card.enquire")}
        </a>
      </div>

      {/*
        The caption fills whatever height the row settles on, and the price is
        pushed to its foot: names read across, prices read across.
      */}
      <div className="flex flex-1 flex-col pt-3.5">
        <h3 className="clamp-3 font-display text-xl font-medium leading-[1.15] text-primary sm:clamp-2 sm:text-[1.375rem]">
          <Link
            to="/products/$slug"
            params={{ slug: product.slug }}
            className="transition-colors hover:text-gold-deep"
          >
            {product.name}
          </Link>
        </h3>
        <SpecLine product={product} className="mt-1.5 text-warmgrey" />
        {sold ? (
          <p className="mt-auto pt-2 text-[15px] font-medium text-warmgrey">{t("card.sold")}</p>
        ) : (
          <p className="nums mt-auto flex flex-wrap items-baseline gap-x-2 pt-2 text-base font-semibold text-ink">
            <bdi className="whitespace-nowrap">
              {formatPKR(product.salePricePkr ?? product.pricePkr)}
            </bdi>
            {onSale && (
              <bdi className="whitespace-nowrap text-[13px] font-normal text-warmgrey line-through">
                {formatPKR(product.pricePkr)}
              </bdi>
            )}
          </p>
        )}
      </div>
    </article>
  );
}

/** The card's own shape, while the pieces are on their way. */
export function ProductCardSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-square w-full rounded-xl" />
      <Skeleton className="mt-4 h-5 w-4/5" />
      <Skeleton className="mt-2.5 h-4 w-1/2" />
      <Skeleton className="mt-3 h-5 w-2/5" />
    </div>
  );
}
