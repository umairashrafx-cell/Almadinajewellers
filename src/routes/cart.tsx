import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, ShoppingBag, X } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { ActionLink } from "@/components/ui/ActionButton";
import { Skeleton } from "@/components/ui/skeleton";

import { lineTotal, orderTotal } from "@/lib/orders";
import { useCart } from "@/hooks/use-cart";
import { useOrderLines } from "@/hooks/use-order-lines";
import { SITE, formatGrams, formatPKR } from "@/lib/site";
import { listedWeightG } from "@/lib/pricing";
import { cn } from "@/lib/utils";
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

  const total = orderTotal(orderLines);
  const count = orderLines.reduce((n, l) => n + l.quantity, 0);
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <EnglishMain>
        <section className="band-y bg-primary px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Breadcrumb current="Your cart" />
            <h1 className="mt-6 font-display text-4xl font-light tracking-wide text-ivory sm:text-5xl">
              Your cart
            </h1>
          </div>
        </section>

        <section className="section-y mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: Math.max(1, Math.min(chosen, 4)) }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ) : orderLines.length === 0 ? (
            <EmptyCart />
          ) : (
            <div className="grid gap-12 lg:grid-cols-[1fr_22rem]">
              <div>
                <p className="nums border-b border-gold/30 pb-4 text-xs text-warmgrey">
                  {count} {count === 1 ? "piece" : "pieces"} chosen
                </p>

                <ul className="divide-y divide-gold/20">
                  {orderLines.map((line) => (
                    <li key={line.product.sku} className="flex gap-4 py-6">
                      <Link to="/products/$slug" params={{ slug: line.product.slug }}>
                        <img
                          src={sizedImage(line.product.images[0] ?? "", 200)}
                          alt={line.product.name}
                          loading="lazy"
                          decoding="async"
                          className="h-24 w-24 shrink-0 object-cover"
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <Link
                          to="/products/$slug"
                          params={{ slug: line.product.slug }}
                          className="font-display text-xl font-light text-primary transition-colors hover:text-gold"
                        >
                          {line.product.name}
                        </Link>
                        <p className="nums mt-1 text-xs text-warmgrey">
                          {line.product.sku} · {line.product.karat} ·{" "}
                          {formatGrams(listedWeightG(line.product))}
                        </p>

                        {/* No quantity to choose: each piece is the only one (lib/cart.ts). */}
                        <div className="mt-4 flex flex-wrap items-center gap-4">
                          <button
                            type="button"
                            onClick={() => remove(line.product.sku)}
                            className="inline-flex items-center gap-1 text-[11px] uppercase tracking-widest text-warmgrey transition-colors hover:text-rose"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        </div>
                      </div>

                      <p className="nums shrink-0 text-right font-display text-lg text-primary">
                        {formatPKR(lineTotal(line))}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <Summary count={count} total={total} />
            </div>
          )}
        </section>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

function Breadcrumb({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-widest text-champagne/70">
        <li>
          <Link to="/" className="transition-colors hover:text-gold">
            Home
          </Link>
        </li>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
        <li aria-current="page" className="text-gold">
          {current}
        </li>
      </ol>
    </nav>
  );
}

function Summary({ count, total }: { count: number; total: number }) {
  return (
    <aside className="h-fit rounded-xl border border-gold/40 bg-champagne/20 p-6">
      <h2 className="font-display text-2xl font-light tracking-wide text-primary">Order summary</h2>

      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-warmgrey">Pieces</dt>
          <dd className="nums text-ink">{count}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-warmgrey">Delivery</dt>
          <dd className="text-ink">Free, insured</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-gold/30 pt-3">
          <dt className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Total
          </dt>
          <dd className="nums font-display text-2xl text-primary">{formatPKR(total)}</dd>
        </div>
      </dl>

      <ActionLink href="/checkout" className="mt-6 w-full">
        Checkout
        <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      </ActionLink>

      <p className="mt-4 text-xs leading-relaxed text-warmgrey">
        Priced against today's gold rate. No payment is taken here.
      </p>
    </aside>
  );
}

function EmptyCart() {
  return (
    <div className="py-20 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-gold/50">
        <ShoppingBag className="h-6 w-6 text-gold" strokeWidth={1.4} />
      </span>
      <h2 className={cn("mt-8 font-display text-3xl font-light tracking-wide text-primary")}>
        Nothing chosen yet
      </h2>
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
