import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { FilterPanel } from "@/components/collection/FilterPanel";
import { ActionButton, ActionLink } from "@/components/ui/ActionButton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
  DrawerClose,
} from "@/components/ui/drawer";

import { CATEGORY_BLURBS, fetchCategoryWithChildren, fetchCollection } from "@/lib/catalogue";
import {
  boundsOf,
  emptyFilters,
  passes,
  sortProducts,
  SORT_OPTIONS,
  type Filters,
  type SortKey,
} from "@/lib/filters";
import { SITE, absoluteUrl, productUrl } from "@/lib/site";
import type { Product } from "@/data/products";
import { PageHero } from "@/components/page/PageHero";
import { englishText } from "@/components/page/EnglishMain";
import { categoryLabel } from "@/lib/strings/page-copy";
import { useT } from "@/lib/strings/site";

const PAGE_SIZE = 12;

/** Turns "gold-bangles" into "Gold Bangles" for the head tag before data loads. */
function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Collections whose slug has been corrected, and where the old address goes.
 *
 * 301 rather than 404: the old URL may be in a customer's WhatsApp history or
 * someone's bookmarks, and a permanent redirect is also what tells a search
 * engine to carry the old address's standing over to the new one rather than
 * treating it as a new page. Kept as a map because the next renamed collection
 * belongs on the line below rather than in another branch.
 *
 * Delete an entry only once the old URL has stopped being requested — this is
 * cheap to keep and expensive to remove early.
 */
const RENAMED_COLLECTIONS: Record<string, string> = {
  // Transposed letters. See the children_rings_slug migration.
  "childern-rings": "children-rings",
};

export const Route = createFileRoute("/collections/$slug")({
  /*
   * The category and the pieces in it.
   *
   * The category answers "does this collection exist?" before anything renders,
   * which is what lets an invented URL 404 instead of returning 200 with a
   * title invented from the slug.
   *
   * The pieces are here because filtering and sorting happening on the client
   * is not a reason to fetch them there. Loading them in a client query left
   * the server's HTML with no product links and no ItemList at all, so the
   * catalogue was reachable only through the sitemap and a collection looked
   * like an empty page to anything that does not run JavaScript.
   */
  loader: async ({ params }) => {
    /*
     * Redirect only once the corrected collection is actually there.
     *
     * The rename happens in the database, and this file deploys on its own
     * schedule — so for as long as the migration has not run, the old slug is
     * still the real one and the new slug is nothing. Redirecting on sight
     * would turn a working page into a permanent redirect to a 404, which is
     * worse than the typo it is fixing and is the kind of mistake a search
     * engine remembers.
     *
     * Checking costs one query, and only on a request for the old address.
     * Once the migration has run this starts redirecting by itself, and if it
     * is ever rolled back the page comes back rather than staying broken.
     */
    const corrected = RENAMED_COLLECTIONS[params.slug];
    if (corrected) {
      // A database fault here should leave the old page working, not error it.
      const target = await fetchCategoryWithChildren(corrected).catch(() => null);
      if (target) {
        throw redirect({ to: "/collections/$slug", params: { slug: corrected }, statusCode: 301 });
      }
    }

    const [found, collection] = await Promise.all([
      fetchCategoryWithChildren(params.slug),
      /*
       * Whether the collection exists is still `found`'s answer, because it is
       * the one that returns null rather than throwing. This call only supplies
       * the pieces, so a failure here costs the server-rendered grid and
       * nothing else — the client query below then fetches them as it used to.
       */
      fetchCollection(params.slug).catch(() => null),
    ]);
    if (!found) throw notFound();
    return { ...found, collection };
  },
  head: ({ loaderData, params }) => {
    /*
     * No loaderData means the loader threw notFound(), so there is no such
     * collection. Titling the page from the slug would name a collection that
     * does not exist — which is how "Not A Real Collection — Al-Madina
     * Jewellers" ended up in the markup of a 404.
     */
    if (!loaderData) {
      return { meta: [{ title: `No such collection — ${SITE.name}` }] };
    }

    const name = loaderData.category.name;
    const title = `${name} — Al-Madina Jewellers`;
    const description = `Browse ${name.toLowerCase()} at Al-Madina Jewellers. Hallmarked gold, certified diamond and 925 silver with weight and stone detail on every piece. Enquire on WhatsApp.`;

    /*
     * An empty collection is a good page to arrive at and a bad page to index.
     *
     * sitemap.xml already leaves these out — a collection joins it the morning
     * something is filed under it — but the sitemap is not the only way in.
     * These pages are in the header navigation, so they are crawled anyway, and
     * seven near-empty pages on a site with fourteen products is most of what a
     * crawler sees. This applies the sitemap's own test to the robots tag so
     * the two agree.
     *
     * `collection` is null when the query failed rather than when the
     * collection is empty, and those must not be treated alike: a database
     * hiccup would otherwise deindex a stocked collection. So this asks for a
     * list that is present and empty, and says nothing when there is no answer.
     *
     * The parent case is already handled — fetchCollection rolls up the
     * children, so Necklace Set counts the pieces in Chokar, Mala, Short and
     * Ghani rather than the nothing filed against the parent itself.
     */
    const known = loaderData.collection?.products;
    const empty = known != null && known.length === 0;

    return {
      meta: [
        { title },
        { name: "description", content: description },
        // follow, not nofollow: the pieces linked from a collection that fills
        // up later should still be found through it.
        ...(empty ? [{ name: "robots", content: "noindex, follow" }] : []),
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}/collections/${params.slug}` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}/collections/${params.slug}` }],
    };
  },
  component: CollectionPage,
  notFoundComponent: CollectionMissing,
});

function CollectionPage() {
  const { slug } = Route.useParams();
  // The loader proved this collection exists and gave us its real name, so the
  // heading no longer has to be guessed from the slug while the list loads.
  const { category: loaded, children: loadedChildren, parent, collection } = Route.useLoaderData();

  /*
   * The loader's pieces seed the query, so the grid is in the server's HTML.
   *
   * Filtering and sorting still happen here, on the client, against the same
   * in-memory set as before — `initialData` only decides what the first render
   * draws. Without it the first paint was eight skeletons, which is also all a
   * crawler that does not run JavaScript ever saw, leaving every product page
   * reachable only through the sitemap.
   */
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["collection", slug],
    queryFn: () => fetchCollection(slug),
    initialData: collection ?? undefined,
  });

  const products = useMemo(() => data?.products ?? [], [data]);
  const bounds = useMemo(() => boundsOf(products), [products]);

  /*
   * Bounded from the loader's pieces, not from an empty list.
   *
   * `boundsOf([])` is a price range of 0 to 0, and `passes` rejects everything
   * priced above it — so seeding the query without seeding these would render
   * the grid empty on the server and fix nothing.
   */
  const [filters, setFilters] = useState<Filters>(() =>
    emptyFilters(boundsOf(collection?.products ?? [])),
  );
  const [sort, setSort] = useState<SortKey>("featured");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [drawerOpen, setDrawerOpen] = useState(false);

  /*
   * Re-bound the sliders when the refetch actually changes the range.
   *
   * Keyed on the range rather than the array: prices are rebuilt from the day's
   * gold rate, so the background refetch hands back a new array most of the
   * time, and resetting on identity would clear a filter the visitor had just
   * set.
   */
  const boundsKey = `${bounds.price[0]}:${bounds.price[1]}:${bounds.weight[0]}:${bounds.weight[1]}`;
  useEffect(() => {
    if (products.length > 0) setFilters(emptyFilters(bounds));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boundsKey]);

  const results = useMemo(() => {
    const matched = products.filter((p) => passes(p, filters));
    return sortProducts(matched, sort);
  }, [products, filters, sort]);

  // Any change to the result set drops us back to the first page.
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [filters, sort]);

  const shown = results.slice(0, visible);
  const category = data?.category ?? loaded;
  const t = useT();
  const heading = categoryLabel(category.name, t.lang);
  const blurb = CATEGORY_BLURBS[slug];
  // From the loader, so the links are in the server HTML from the first byte.
  const children = data?.children ?? loadedChildren;

  const clear = () => setFilters(emptyFilters(bounds));

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <CollectionItemList heading={heading} products={shown} />

      <main>
        <PageHero
          title={heading}
          intro={blurb ? <span {...englishText(t.lang)}>{blurb}</span> : undefined}
          home={t("crumb.home")}
          trail={[
            { name: t("coll.title"), path: "/collections" },
            // A sub-category sits under its parent, in the markup as on the page.
            ...(parent
              ? [
                  {
                    name: categoryLabel(parent.name, t.lang),
                    path: `/collections/${parent.slug}`,
                  },
                ]
              : []),
            { name: heading, path: `/collections/${slug}` },
          ]}
        >
          {/*
            The kinds within this collection, where there are any. Shown as
            links rather than filters because they are how customers name what
            they want at the counter — someone asking for a mala set is not
            narrowing a list of necklaces, they are asking for a mala set.
          */}
          {children.length > 0 ? (
            <nav aria-label={t("coll.kindsOf", { name: heading })}>
              <ul className="flex flex-wrap gap-2.5">
                {children.map((child) => (
                  <li key={child.slug}>
                    <Link
                      to="/collections/$slug"
                      params={{ slug: child.slug }}
                      className="inline-flex min-h-11 items-center rounded-action border border-gold/50 px-5 text-sm font-medium text-primary transition-colors hover:border-primary hover:bg-primary hover:text-ivory"
                    >
                      {categoryLabel(child.name, t.lang)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </PageHero>

        <div className="section-first mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="lg:flex lg:gap-14">
            {/* Desktop sidebar */}
            <aside className="hidden w-60 shrink-0 lg:block" aria-busy={isPending}>
              {isPending ? (
                <FilterSkeleton />
              ) : (
                <FilterPanel
                  products={products}
                  filters={filters}
                  bounds={bounds}
                  onChange={setFilters}
                  onClear={clear}
                />
              )}
            </aside>

            <div className="min-w-0 flex-1">
              {/*
                Wrapped, and the count kept on one line. At 375px "6 pieces"
                was breaking across two lines to make room for the two
                controls beside it, so the toolbar on the commonest phone
                opened with a broken sentence.
              */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <p className="nums whitespace-nowrap text-sm text-warmgrey" aria-live="polite">
                  {isPending
                    ? t("coll.loading")
                    : t(results.length === 1 ? "coll.piece" : "coll.pieces", { n: results.length })}
                </p>

                <div className="ms-auto flex items-center gap-3">
                  {/* Mobile filter trigger */}
                  <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
                    <DrawerTrigger asChild>
                      <button
                        type="button"
                        className="flex min-h-11 items-center gap-2 rounded-action border border-gold/60 px-5 text-sm font-medium text-ink transition-colors hover:border-gold hover:bg-champagne/40 lg:hidden"
                      >
                        <SlidersHorizontal
                          className="h-4 w-4"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        {t("coll.filter")}
                      </button>
                    </DrawerTrigger>
                    <DrawerContent className="max-h-[85vh] bg-ivory">
                      <DrawerTitle className="sr-only">{t("coll.refine")}</DrawerTitle>
                      <div className="overflow-y-auto px-4 pb-6 pt-3">
                        <FilterPanel
                          products={products}
                          filters={filters}
                          bounds={bounds}
                          onChange={setFilters}
                          onClear={clear}
                        />
                      </div>
                      <div className="border-t border-gold/30 p-4">
                        <DrawerClose asChild>
                          <ActionButton className="w-full">
                            {t(results.length === 1 ? "coll.showOne" : "coll.show", {
                              n: results.length,
                            })}
                          </ActionButton>
                        </DrawerClose>
                      </div>
                    </DrawerContent>
                  </Drawer>

                  <label className="flex items-center gap-2">
                    <span className="sr-only">{t("coll.sortBy")}</span>
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value as SortKey)}
                      className="select-field min-h-11 rounded-action border border-gold/60 bg-transparent pl-5 text-sm font-medium text-ink transition-colors hover:border-gold hover:bg-champagne/40"
                    >
                      {SORT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {t(`sort.${o.value}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Grid */}
              {/*
                A failed refetch only takes the page over when it has left us
                with nothing to show. The pieces now arrive with the document,
                so a later network fault should not replace a grid the visitor
                is already reading with an error about loading it.
              */}
              {isError && products.length === 0 ? (
                <ErrorState message={(error as Error)?.message} />
              ) : isPending ? (
                <GridSkeleton />
              ) : results.length === 0 ? (
                products.length === 0 ? (
                  <NoPieces />
                ) : (
                  <EmptyState onClear={clear} />
                )
              ) : (
                <>
                  {/*
                    The grid is the other half of this page and had no name, so
                    the cards' own h3s had nothing to hang from. It is named
                    for a screen reader rather than on screen: the h1 above
                    already says which collection this is, and repeating it in
                    the layout would be furniture.
                  */}
                  <h2 className="sr-only">{t("coll.piecesIn", { name: heading })}</h2>
                  <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-4 md:grid-cols-3 lg:gap-x-6 lg:gap-y-12 xl:grid-cols-4">
                    {shown.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>

                  {visible < results.length && (
                    <div className="mt-16 text-center">
                      <ActionButton
                        variant="outline"
                        onClick={() => setVisible((v) => v + PAGE_SIZE)}
                      >
                        {t("coll.loadMore")}
                      </ActionButton>
                      <p className="nums mt-4 text-sm text-warmgrey">
                        {t("coll.showing", { shown: shown.length, total: results.length })}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

function GridSkeleton() {
  return (
    <div
      aria-busy="true"
      className="mt-6 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-4 md:grid-cols-3 lg:gap-x-6 lg:gap-y-12 xl:grid-cols-4"
    >
      {Array.from({ length: 8 }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

function FilterSkeleton() {
  return (
    <div className="space-y-8">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i}>
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-5/6" />
          <Skeleton className="mt-2 h-4 w-4/6" />
        </div>
      ))}
    </div>
  );
}

/*
 * The collection itself is empty — no filter is hiding anything. Offering to
 * clear filters here sends people to a button that cannot change the answer,
 * so this says the piece simply is not on the site yet and points at the
 * things that will help: the rest of the catalogue, or asking us directly.
 */
function NoPieces() {
  const t = useT();
  return (
    <div className="py-24 text-center">
      <h2 className="type-sub text-primary">{t("coll.emptyTitle")}</h2>
      <p className="mx-auto mt-3 max-w-md text-base text-warmgrey">{t("coll.emptyBody")}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <ActionLink variant="outline" href="/collections">
          {t("coll.browseAll")}
        </ActionLink>
        <ActionLink href="/custom-order">{t("coll.haveMade")}</ActionLink>
      </div>
    </div>
  );
}

function EmptyState({ onClear }: { onClear: () => void }) {
  const t = useT();
  return (
    <div className="py-24 text-center">
      <h2 className="type-sub text-primary">{t("coll.noMatch")}</h2>
      <p className="mt-3 text-base text-warmgrey">{t("coll.widen")}</p>
      <ActionButton variant="outline" className="mt-8" onClick={onClear}>
        {t("coll.clearAll")}
      </ActionButton>
    </div>
  );
}

function ErrorState({ message }: { message?: string }) {
  const t = useT();
  return (
    <div className="py-24 text-center">
      <h2 className="type-sub text-primary">{t("coll.failed")}</h2>
      <p className="mt-3 text-base text-warmgrey">{message ?? t("coll.refresh")}</p>
    </div>
  );
}

/**
 * The pieces on this page, as an ordered list.
 *
 * This is what lets a collection appear as a list of named products rather than
 * one undifferentiated page. It is built from the same data the grid draws, so
 * now that the loader supplies that, the list ships in the server's HTML with
 * the products it describes rather than appearing on a second pass.
 *
 * It lists the pieces currently shown, so a filtered view describes itself
 * honestly rather than claiming the whole collection.
 */
function CollectionItemList({ heading, products }: { heading: string; products: Product[] }) {
  if (products.length === 0) return null;

  const schema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: heading,
    numberOfItems: products.length,
    itemListElement: products.map((product, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: product.name,
        sku: product.sku,
        url: productUrl(product.slug),
        image: absoluteUrl(product.images[0]),
        offers: {
          "@type": "Offer",
          priceCurrency: "PKR",
          price: product.salePricePkr ?? product.pricePkr,
          availability: "https://schema.org/InStock",
        },
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      // Catalogue data, serialised. No user input reaches it.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

/** No collection has this slug. Served with a 404 so the URL leaves the index. */
function CollectionMissing() {
  const t = useT();
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />
      <div className="section-y mx-auto max-w-2xl px-4 text-center">
        <h1 className="type-title text-primary">{t("coll.missing")}</h1>
        <p className="mt-4 text-base leading-relaxed text-warmgrey">{t("coll.missingBody")}</p>
        <div className="mt-10 flex justify-center">
          <ActionLink href="/collections">{t("coll.browse")}</ActionLink>
        </div>
      </div>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
