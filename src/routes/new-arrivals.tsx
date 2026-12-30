import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { PageHero } from "@/components/page/PageHero";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";

import { fetchNewArrivals } from "@/lib/catalogue";
import { SITE } from "@/lib/site";
import { EnglishMain } from "@/components/page/EnglishMain";

export const Route = createFileRoute("/new-arrivals")({
  /*
   * The newest pieces, so they are in the server's HTML.
   *
   * This is the page a returning customer checks and the one most likely to be
   * crawled often, which makes it the worst page on the site to have shipped as
   * an empty grid of skeletons.
   */
  loader: () => fetchNewArrivals().catch(() => null),
  head: () => {
    const title = `New Arrivals — ${SITE.name}`;
    const description =
      "The latest pieces to reach the counter: hallmarked 22K gold, certified diamond and 925 silver, with weight and stone detail on every piece.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}/new-arrivals` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}/new-arrivals` }],
    };
  },
  component: NewArrivalsPage,
});

function NewArrivalsPage() {
  // Seeded by the loader, so the grid renders with the document.
  const loaded = Route.useLoaderData();

  const { data, isPending, isError } = useQuery({
    queryKey: ["new-arrivals"],
    queryFn: fetchNewArrivals,
    staleTime: 5 * 60 * 1000,
    initialData: loaded ?? undefined,
  });

  const products = data ?? [];

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <EnglishMain>
        <PageHero
          title="New arrivals"
          intro="The latest pieces to reach the counter, newest first. Everything here is hallmarked and weighed in front of you."
          trail={[{ name: "New Arrivals", path: "/new-arrivals" }]}
        />

        <section className="section-first mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="sr-only">Newest pieces</h2>
          <p
            className="nums border-b border-gold/30 pb-4 text-sm text-warmgrey"
            aria-busy={isPending}
          >
            {isPending
              ? "Loading…"
              : `${products.length} ${products.length === 1 ? "piece" : "pieces"}`}
          </p>

          {/*
            Only when the failure left us with nothing. The pieces arrive with
            the document now, so a later refetch fault should not replace a grid
            the visitor is reading with an apology for not loading it.
          */}
          {isError && products.length === 0 ? (
            <div className="py-24 text-center">
              <h2 className="type-sub text-primary">These didn't load</h2>
              <p className="mt-3 text-sm text-warmgrey">Please refresh and try again.</p>
            </div>
          ) : isPending ? (
            <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:gap-x-6 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="py-24 text-center">
              <h2 className="type-sub text-primary">Nothing new just yet</h2>
              <p className="mt-3 text-sm text-warmgrey">
                New work reaches the counter most weeks. Browse the collections in the meantime.
              </p>
              <ActionLink variant="outline" className="mt-8" href="/collections">
                All collections
              </ActionLink>
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:gap-x-6 xl:grid-cols-4">
              {products.map((product, i) => (
                <Reveal key={product.id} delay={(i % 4) * 80}>
                  <ProductCard product={product} />
                </Reveal>
              ))}
            </div>
          )}
        </section>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
