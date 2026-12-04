import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { fetchHomeRails, type HomeRails } from "@/lib/catalogue";
import { formatGrams, formatPKR } from "@/lib/site";
import { listedWeightG } from "@/lib/pricing";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { responsiveImage } from "@/lib/images";
import { useT } from "@/lib/strings/site";

/** Horizontal-scroll carousel of flagship bridal sets, heaviest first. */
export function SignatureBridal({ initial }: { initial?: HomeRails | undefined }) {
  const { data, isPending } = useQuery({
    queryKey: ["home-rails"],
    queryFn: fetchHomeRails,
    staleTime: 5 * 60 * 1000,
    // From the homepage loader, so the sets are linked in the document.
    initialData: initial,
  });

  const sets = data?.bridal ?? [];
  const t = useT();

  /*
   * A heading promising our heaviest sets, over an empty strip, reads as a
   * fault. While the category has nothing in it the section stands down
   * entirely rather than announcing an absence.
   */
  if (!isPending && sets.length === 0) return null;

  return (
    <section className="section-y bg-primary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t("home.flagship")}
          title={t("home.signature")}
          description={t("home.signatureLead")}
          tone="light"
          align="left"
        />
      </div>

      <div className="no-scrollbar mt-14 flex snap-x snap-mandatory gap-6 overflow-x-auto px-4 pb-4 sm:px-6 lg:px-8">
        {isPending
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="w-[280px] shrink-0 sm:w-[340px]">
                <Skeleton className="aspect-[4/5] w-full bg-primary-deep" />
                <Skeleton className="mt-5 h-7 w-3/4 bg-primary-deep" />
                <Skeleton className="mt-3 h-3 w-1/2 bg-primary-deep" />
                <Skeleton className="mt-3 h-4 w-1/3 bg-primary-deep" />
              </div>
            ))
          : sets.map((set, i) => (
              <Reveal
                key={set.id}
                delay={(i % 4) * 80}
                className="w-[280px] shrink-0 snap-start sm:w-[340px]"
              >
                <Link
                  to="/products/$slug"
                  params={{ slug: set.slug }}
                  className="piece-card-dark group flex h-full flex-col"
                  aria-label={set.name}
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-primary-deep">
                    <img
                      {...responsiveImage(
                        set.images[0] ?? "",
                        [400, 600, 900],
                        "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
                      )}
                      alt={set.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <span className="absolute start-0 top-0 bg-primary-deep/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-champagne">
                      {set.karat}
                    </span>
                  </div>
                  {/*
                    As on the piece card: the name is held to two lines and
                    the price pushed to the foot, so the rail's figures sit on
                    one line across rather than wherever each name happens to
                    end.
                  */}
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="clamp-2 min-h-[4rem] font-display text-2xl font-light leading-snug tracking-wide text-ivory">
                      {set.name}
                    </h3>
                    <p className="nums mt-2 text-xs text-champagne/70">
                      <bdi>
                        {formatGrams(listedWeightG(set))} · {set.stones}
                      </bdi>
                    </p>
                    <div className="mt-4 flex-1" />
                    <div className="hairline opacity-40" />
                    <p className="nums mt-3 text-base font-semibold text-gold-light">
                      {formatPKR(set.salePricePkr ?? set.pricePkr)}
                    </p>
                  </div>
                </Link>
              </Reveal>
            ))}
      </div>
    </section>
  );
}
