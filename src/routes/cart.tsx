import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Plus, ShoppingBag, Trash2 } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { Assurances } from "@/components/order/Assurances";
import { OrderBill } from "@/components/order/OrderBill";
import { OrderSteps } from "@/components/order/OrderSteps";
import { ActionLink } from "@/components/ui/ActionButton";
import { Skeleton } from "@/components/ui/skeleton";

import { lineTotal, type OrderLine } from "@/lib/orders";
import { useCart } from "@/hooks/use-cart";
import { useOrderLines } from "@/hooks/use-order-lines";
import { SITE, formatGrams, formatPKR } from "@/lib/site";
import { listedWeightG } from "@/lib/pricing";
import { sizedImage } from "@/lib/images";
import { EnglishMain } from "@/components/page/EnglishMain";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: `Your Cart — ${SITE.name}` },
      {
        name: "description",
        content:
          "Review the pieces you have chosen and send your order to Al-Madina Jewellers. Payment is arranged in store, or in full before the piece is posted.",
      },
      // A per-visitor page. Nothing here belongs in a search index.
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { remove } = useCart();
  const { orderLines, chosen, loading } = useOrderLines();

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <EnglishMain>
        <section className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: Math.max(1, Math.min(chosen, 4)) }).map((_, i) => (
                <Skeleton key={i} className="h-40 w-full" />
              ))}
            </div>
          ) : orderLines.length === 0 ? (
            <EmptyCart />
          ) : (
            <>
              <OrderSteps at={1} />
              <h1 className="mt-8 font-display text-4xl font-light tracking-wide text-primary sm:text-5xl">
                Your cart
              </h1>

              <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_24rem]">
                <div>
                  <ul className="space-y-4">
                    {orderLines.map((line) => (
                      <CartPiece
                        key={line.product.sku}
                        line={line}
                        onRemove={() => remove(line.product.sku)}
                      />
                    ))}
                  </ul>
                  <ActionLink variant="outline" href="/collections" className="mt-6">
                    <Plus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    Add another piece
                  </ActionLink>
                </div>

                <aside className="lg:sticky lg:top-32">
                  <OrderBill lines={orderLines} />
                  <ActionLink href="/checkout" className="mt-5 h-12 w-full">
                    Checkout
                    <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </ActionLink>
                  <Assurances className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2" />
                </aside>
              </div>
            </>
          )}
        </section>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

function CartPiece({ line, onRemove }: { line: OrderLine; onRemove: () => void }) {
  const { product } = line;
  const page = { to: "/products/$slug", params: { slug: product.slug } } as const;

  return (
    <li className="flex gap-3 rounded-xl border border-gold/30 bg-white p-3 sm:gap-6 sm:p-4">
      <Link {...page} className="shrink-0 overflow-hidden rounded-lg">
        <img
          src={sizedImage(product.images[0] ?? "", 400)}
          alt={product.name}
          decoding="async"
          className="h-26 w-26 object-cover transition-transform duration-500 hover:scale-[1.04] sm:h-40 sm:w-40"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col sm:py-1">
        <Link
          {...page}
          className="font-display text-xl leading-snug text-primary transition-colors hover:text-gold-deep sm:text-2xl"
        >
          {product.name}
        </Link>
        <p className="nums mt-1.5 text-sm text-ink">
          {product.karat}, {formatGrams(listedWeightG(product))}
        </p>
        <p className="nums mt-0.5 text-xs text-warmgrey">{product.sku}</p>

        {/* No quantity to choose: each piece is the only one (lib/cart.ts). */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 pt-2">
          <p className="nums text-base font-semibold text-ink sm:text-lg">
            {formatPKR(lineTotal(line))}
          </p>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${product.name}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-warmgrey transition-colors hover:text-rose"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

function EmptyCart() {
  return (
    <div className="py-20 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-gold/50">
        <ShoppingBag className="h-6 w-6 text-gold" strokeWidth={1.4} />
      </span>
      <h1 className="mt-8 font-display text-3xl font-light tracking-wide text-primary">
        Your cart is empty
      </h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-warmgrey">
        Add the pieces you are interested in and send them to us in one message. We will confirm
        weights and the day's rate before anything is charged.
      </p>
      <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
        <ActionLink href="/collections">Browse collections</ActionLink>
        <ActionLink variant="outline" href="/bridal">
          See bridal sets
        </ActionLink>
      </div>
    </div>
  );
}
