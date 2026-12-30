import { ArrowRight, ShoppingBag } from "lucide-react";
import { Link } from "@tanstack/react-router";

import type { Product } from "@/data/products";
import { ActionButton, ActionLink } from "@/components/ui/ActionButton";
import { ButtonIcon } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useCart } from "@/hooks/use-cart";
import { CARD_SIZES, CARD_WIDTHS, responsiveImage } from "@/lib/images";
import { listedWeightG } from "@/lib/pricing";
import { formatGrams, formatPKR, productEnquiryLink, similarPieceLink } from "@/lib/site";
import { useT } from "@/lib/strings/site";

/**
 * One piece, read without leaving the grid.
 *
 * Somebody scanning twenty bangles wants the weight and the price of the
 * fourth one, not a page load and a journey back. This is the detail page's
 * opening answer — picture, purity, weight, stones, price — and the two things
 * they are likely to do next, with a way through to the full page for
 * everything else. It deliberately carries no description, no care notes and
 * no certification: a panel that holds the whole page is the page, and then
 * there is no reason for either of them.
 *
 * The caller owns the <Dialog>, so the card's button is the trigger and the
 * panel is only rendered while it is open.
 */
export function QuickView({ product }: { product: Product }) {
  const t = useT();
  const sold = Boolean(product.soldAt);
  const onSale = !sold && typeof product.salePricePkr === "number";

  return (
    <DialogContent className="max-w-3xl gap-0 overflow-hidden border-gold/30 bg-ivory p-0">
      {/* The name is the panel's title; the heading below is the visible one. */}
      <DialogTitle className="sr-only">{product.name}</DialogTitle>

      <div className="grid max-h-[85vh] gap-0 overflow-y-auto sm:grid-cols-2">
        {/*
          Square beside the details on a wide screen, and a band above them on
          a phone, where a square photograph pushes Add to cart off the
          bottom of the panel and the one thing the customer came to tap has
          to be scrolled to.
        */}
        <div className="relative h-56 bg-muted sm:h-auto sm:aspect-square">
          <img
            {...responsiveImage(product.images[0] ?? "", CARD_WIDTHS, CARD_SIZES)}
            alt={product.name}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          {sold ? (
            <span className="absolute end-0 top-0 bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-ivory">
              {t("card.sold")}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col p-6 sm:p-7">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-warmgrey">
            <bdi>{product.category}</bdi>
          </p>

          <h2
            dir="auto"
            className="mt-2 font-display text-xl font-normal leading-snug tracking-wide text-primary"
          >
            {product.name}
          </h2>

          {sold ? null : (
            <p className="nums mt-3 flex items-baseline gap-2 text-2xl font-semibold text-ink">
              {formatPKR(product.salePricePkr ?? product.pricePkr)}
              {onSale && (
                <span className="text-sm font-normal text-warmgrey line-through">
                  {formatPKR(product.pricePkr)}
                </span>
              )}
            </p>
          )}

          <dl className="mt-5 space-y-2.5 text-sm">
            <Row label={t("compare.karat")} value={product.karat} />
            <Row label={t("compare.weight")} value={formatGrams(listedWeightG(product))} />
            {/* Plenty of pieces are plain gold, and an empty row reads as a
                figure the shop forgot to fill in. */}
            {product.stones ? <Row label={t("compare.stones")} value={product.stones} /> : null}
          </dl>

          <div className="mt-6 flex flex-col gap-2.5">
            {sold ? null : <AddToCart sku={product.sku} />}

            <ActionLink
              variant="outline"
              href={
                sold
                  ? similarPieceLink(product.name, product.sku)
                  : productEnquiryLink(product.name, product.sku)
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              <ButtonIcon tone="whatsapp">
                <WhatsAppIcon />
              </ButtonIcon>
              {sold ? t("card.similar") : t("card.enquire")}
            </ActionLink>

            <Link
              to="/products/$slug"
              params={{ slug: product.slug }}
              className="mt-1 text-center text-xs font-semibold uppercase tracking-widest text-gold-deep underline-offset-4 hover:underline"
            >
              {t("quick.full")}
            </Link>
          </div>
        </div>
      </div>
    </DialogContent>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-warmgrey">{label}</dt>
      {/* English specs on an Urdu page: without this the units land at the
          wrong end of the line. */}
      <dd dir="auto" className="nums text-end text-ink">
        {value}
      </dd>
    </div>
  );
}

/**
 * The same two states the detail page's button has, so a piece added here and
 * a piece added there read identically — see AddToCart in routes/products.
 */
function AddToCart({ sku }: { sku: string }) {
  const { add, has, count } = useCart();
  const t = useT();

  if (has(sku)) {
    return (
      <Link
        to="/checkout"
        className="inline-flex h-11 items-center justify-center gap-2.5 rounded-action bg-primary px-7 text-[12px] font-semibold uppercase tracking-widest text-ivory transition-colors hover:bg-primary/90"
      >
        {t("order.in", { n: count })}
        <ArrowRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden="true" />
      </Link>
    );
  }

  return (
    <ActionButton onClick={() => add(sku)}>
      <ButtonIcon tone="onGold">
        <ShoppingBag strokeWidth={1.6} />
      </ButtonIcon>
      {t("order.add")}
    </ActionButton>
  );
}
