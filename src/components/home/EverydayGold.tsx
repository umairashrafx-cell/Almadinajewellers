import { useQuery } from "@tanstack/react-query";

import { fetchHomeRails, type HomeRails } from "@/lib/catalogue";
import { formatPKR } from "@/lib/site";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TextLink } from "@/components/ui/TextLink";
import { useT } from "@/lib/strings/site";

/** Accessible price points: 2 / 3 / 4 column responsive grid. */
export function EverydayGold({ initial }: { initial?: HomeRails | undefined }) {
  const { data, isPending } = useQuery({
    queryKey: ["home-rails"],
    queryFn: fetchHomeRails,
    staleTime: 5 * 60 * 1000,
    // From the homepage loader, so the pieces are linked in the document.
    initialData: initial,
  });

  const products = data?.everyday ?? [];
  const t = useT();
  // The real entry price, rather than a fixed claim.
  const from = products.length > 0 ? products[0]! : undefined;

  // Nothing to show means no section, rather than a heading over a blank grid.
  if (!isPending && products.length === 0) return null;

  return (
    <section className="section-y bg-ivory">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title={t("home.everydayGold")}
          description={
            <>
              {t("home.everydayLead")}
              {from ? (
                <span className="nums mt-1 block font-medium text-ink">
                  {t("home.from", { price: formatPKR(from.salePricePkr ?? from.pricePkr) })}
                </span>
              ) : null}
            </>
          }
          aside={<TextLink to="/collections">{t("nav.allCollections")}</TextLink>}
        />

        <div
          className="mt-8 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-4 md:grid-cols-3 lg:mt-12 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-12"
          aria-busy={isPending}
        >
          {isPending
            ? Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </div>
    </section>
  );
}
