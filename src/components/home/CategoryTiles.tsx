import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { categoryTree, fetchCategories, type Category } from "@/lib/catalogue";
import { categories as fallbackCategories } from "@/data/products";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { CARD_SIZES, CARD_WIDTHS, responsiveImage } from "@/lib/images";
import { categoryLabel } from "@/lib/strings/page-copy";
import { useT } from "@/lib/strings/site";

/**
 * Tall image tiles, one per top-level category.
 *
 * Reads the live categories rather than the bundled list, so a category added
 * to the catalogue appears here too. Sub-categories are deliberately left out:
 * this is the front door, and the four kinds of necklace set are a decision to
 * make on the Necklace Set page rather than on the way to it.
 */
export function CategoryTiles({ initial }: { initial?: Category[] | undefined }) {
  const { data } = useQuery({
    queryKey: ["categories"],
    queryFn: fetchCategories,
    staleTime: 5 * 60 * 1000,
    // From the homepage loader, so these six links are in the document rather
    // than standing on the bundled fallback list until the query lands.
    initialData: initial,
  });

  const t = useT();
  const tiles = categoryTree(
    data ?? fallbackCategories.map((c, i) => ({ ...c, sortOrder: i, parentSlug: null })),
  );

  return (
    <section id="categories" className="section-y scroll-mt-24 bg-ivory">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow={t("home.house")} title={t("home.byCategory")} />

        {/*
          Wrapped rather than a grid, so an odd count centres.

          There are seven live categories and the grid was three wide, which
          left the seventh alone against the left margin looking like something
          had failed to load. A wrapped row with the last line centred holds
          for any number the shop adds, which is the point: the layout should
          not need revisiting the next time a category is created in the admin.
        */}
        <div className="mt-14 flex flex-wrap justify-center gap-4 lg:gap-6">
          {tiles.map((cat, i) => (
            <Reveal
              key={cat.slug}
              delay={(i % 3) * 80}
              className="basis-[calc(50%-0.5rem)] md:basis-[calc(33.333%-0.667rem)] lg:basis-[calc(33.333%-1rem)]"
            >
              <Link
                to="/collections/$slug"
                params={{ slug: cat.slug }}
                className="group relative block aspect-[3/4] overflow-hidden bg-muted"
                aria-label={t("home.browse", { name: categoryLabel(cat.name, t.lang) })}
              >
                <img
                  {...responsiveImage(cat.image, CARD_WIDTHS, CARD_SIZES)}
                  alt={cat.name}
                  loading="lazy"
                  decoding="async"
                  width={800}
                  height={1100}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
                <span
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to top, oklch(0.16 0.035 160 / 0.85) 0%, oklch(0.16 0.035 160 / 0.25) 45%, transparent 70%)",
                  }}
                />
                {/*
                  A gold line set in from the edge, the way a tray is lined.
                  It is drawn at all times so the tile has an edge to it, and
                  brightens as the picture is pointed at.
                */}
                <span className="pointer-events-none absolute inset-3 border border-gold/0 transition-colors duration-500 group-hover:border-gold/45 sm:inset-4" />
                <span className="absolute inset-x-0 bottom-0 p-5 text-center">
                  <span className="block font-display text-xl tracking-wide text-ivory drop-shadow-[0_1px_8px_oklch(0.16_0.035_160/0.7)] sm:text-2xl">
                    {categoryLabel(cat.name, t.lang)}
                  </span>
                  <span className="mx-auto mt-3 block h-px w-8 bg-gold transition-all duration-500 group-hover:w-16" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
