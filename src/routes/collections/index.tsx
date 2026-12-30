import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { CategoryGrid, CategoryTile } from "@/components/home/CategoryTiles";
import { PageHero } from "@/components/page/PageHero";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryTree, fetchCategories } from "@/lib/catalogue";
import { SITE } from "@/lib/site";
import { useT } from "@/lib/strings/site";

const title = "Collections — Al-Madina Jewellers";
const description =
  "Bridal sets, gold bangles, rings, earrings, lockets and 925 silver essentials. Hallmarked, weighed and priced against the day's gold rate.";

export const Route = createFileRoute("/collections/")({
  /*
   * The categories, so the six collection links are in the server's HTML.
   *
   * This page is the catalogue's front door; fetched in the browser it served
   * a grid of six skeletons to anything that does not run JavaScript, which is
   * a hub page with no links out of it.
   */
  loader: () => fetchCategories(),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE.origin}/collections` },
    ],
    links: [{ rel: "canonical", href: `${SITE.origin}/collections` }],
  }),
  component: CollectionsIndex,
});

function CollectionsIndex() {
  // Seeded from the loader, so the first render is the real grid rather than
  // six skeletons. The query still refreshes it in the background.
  const loaded = Route.useLoaderData();
  const t = useT();

  const { data, isPending } = useQuery({
    queryKey: ["categories"],
    queryFn: fetchCategories,
    initialData: loaded,
  });

  // The shop's main categories first, then the kinds within them in the same
  // order, rather than all of them in one shuffled run.
  const tree = categoryTree(data ?? []);
  const kinds = tree.flatMap((top) => top.children);

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <main>
        <PageHero
          title={t("coll.title")}
          intro={t.lang === "ur" ? t("coll.lead") : description}
          home={t("crumb.home")}
          trail={[{ name: t("coll.title"), path: "/collections" }]}
        />

        <section
          className="section-first mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
          aria-busy={isPending}
        >
          <h2 className="sr-only">{t("coll.browseCatalogue")}</h2>
          {isPending ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[4/5] w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <CategoryGrid tiles={tree} />
          )}

          {kinds.length > 0 ? (
            <>
              <h2 className="type-heading mt-16 text-primary lg:mt-24">{t("coll.byKind")}</h2>
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:mt-8 lg:grid-cols-5">
                {kinds.map((kind) => (
                  <li key={kind.slug}>
                    <CategoryTile category={kind} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
