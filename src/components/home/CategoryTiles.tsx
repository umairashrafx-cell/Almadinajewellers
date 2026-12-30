import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { categoryTree, fetchCategories, type Category } from "@/lib/catalogue";
import { categories as fallbackCategories } from "@/data/products";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TextLink } from "@/components/ui/TextLink";
import { CARD_WIDTHS, responsiveImage } from "@/lib/images";
import { categoryLabel } from "@/lib/strings/page-copy";
import { useT } from "@/lib/strings/site";
import { cn } from "@/lib/utils";

/**
 * Image tiles, one per top-level category.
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
    // From the homepage loader, so these links are in the document rather
    // than standing on the bundled fallback list until the query lands.
    initialData: initial,
  });

  const t = useT();
  const tiles = categoryTree(
    data ?? fallbackCategories.map((c, i) => ({ ...c, sortOrder: i, parentSlug: null })),
  );

  return (
    <section id="categories" className="section-y scroll-mt-20 bg-ivory">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title={t("home.byCategory")}
          aside={<TextLink to="/collections">{t("nav.allCollections")}</TextLink>}
        />

        <CategoryGrid tiles={tiles} className="mt-8 lg:mt-12" />
      </div>
    </section>
  );
}

type Tile = Pick<Category, "slug" | "name" | "image">;

/** The shop's kinds of piece, as pictures. */
export function CategoryGrid({ tiles, className }: { tiles: Tile[]; className?: string }) {
  /*
   * Seven categories leave one alone on a row of its own at every width. So
   * with seven the first stands four times as large, and the grid closes: two
   * full rows of five, or of three on a tablet, or three of two on a phone.
   */
  const lead = tiles.length === 7;

  return (
    <ul
      className={cn(
        "grid grid-cols-2 gap-3 sm:gap-4",
        lead ? "md:grid-cols-3 lg:grid-cols-5" : "md:grid-cols-3 lg:grid-cols-4",
        className,
      )}
    >
      {tiles.map((cat, i) => {
        const big = lead && i === 0;
        return (
          <li
            key={cat.slug}
            className={cn(big && "col-span-2 md:col-span-3 lg:col-span-2 lg:row-span-2")}
          >
            <CategoryTile category={cat} big={big} />
          </li>
        );
      })}
    </ul>
  );
}

/** One category: its picture, with its name on it. */
export function CategoryTile({
  category,
  big = false,
}: {
  category: Tile;
  /** Drawn at twice the size, as the first tile of the home page's grid. */
  big?: boolean;
}) {
  const t = useT();
  const name = categoryLabel(category.name, t.lang);
  return (
    <Link
      to="/collections/$slug"
      params={{ slug: category.slug }}
      className={cn(
        "group relative block overflow-hidden rounded-xl bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-deep",
        big ? "aspect-[4/3] md:aspect-[21/9] lg:aspect-auto lg:h-full" : "aspect-[4/5]",
      )}
      aria-label={t("home.browse", { name })}
    >
      <img
        {...responsiveImage(
          category.image,
          CARD_WIDTHS,
          big
            ? "(min-width: 1024px) 40vw, 100vw"
            : "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw",
        )}
        alt=""
        loading="lazy"
        decoding="async"
        width={800}
        height={1100}
        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_top,oklch(0.16_0.035_160/0.82)_0%,oklch(0.16_0.035_160/0.2)_38%,transparent_60%)]"
      />
      <span
        className={cn(
          "type-sub absolute inset-x-0 bottom-0 p-4 text-ivory",
          big ? "sm:p-6 sm:text-4xl" : "text-xl sm:text-2xl",
        )}
      >
        {name}
      </span>
    </Link>
  );
}
