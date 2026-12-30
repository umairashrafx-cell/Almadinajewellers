import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { fetchHomeRails, type HomeRails } from "@/lib/catalogue";
import { formatPKR } from "@/lib/site";
import { SpecLine } from "@/components/product/SpecLine";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Skeleton } from "@/components/ui/skeleton";
import { responsiveImage } from "@/lib/images";
import { useT } from "@/lib/strings/site";

const CARD = "w-[17rem] shrink-0 snap-start sm:w-80";

const ARROW =
  "grid h-11 w-11 place-items-center rounded-action border border-gold/50 text-champagne transition-colors hover:border-gold hover:bg-gold hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Horizontal-scroll rail of flagship bridal sets, heaviest first. */
export function SignatureBridal({ initial }: { initial?: HomeRails | undefined }) {
  const { data, isPending } = useQuery({
    queryKey: ["home-rails"],
    queryFn: fetchHomeRails,
    staleTime: 5 * 60 * 1000,
    // From the homepage loader, so the sets are linked in the document.
    initialData: initial,
  });

  const rail = useRef<HTMLUListElement>(null);
  const sets = data?.bridal ?? [];
  const t = useT();

  /*
   * A heading promising our heaviest sets, over an empty strip, reads as a
   * fault. While the category has nothing in it the section stands down
   * entirely rather than announcing an absence.
   */
  if (!isPending && sets.length === 0) return null;

  /** One card along, in the direction the page is read. */
  const step = (by: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const card = el.firstElementChild?.getBoundingClientRect().width ?? 320;
    const rtl = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: by * rtl * (card + 20), behavior: "smooth" });
  };

  return (
    <section className="section-y bg-primary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title={t("home.signature")}
          description={t("home.signatureLead")}
          tone="light"
          aside={
            <div className="hidden gap-2.5 sm:flex">
              <button
                type="button"
                className={ARROW}
                aria-label={t("home.railBack")}
                onClick={() => step(-1)}
              >
                <ChevronLeft
                  className="h-5 w-5 rtl:-scale-x-100"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                className={ARROW}
                aria-label={t("home.railNext")}
                onClick={() => step(1)}
              >
                <ChevronRight
                  className="h-5 w-5 rtl:-scale-x-100"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </button>
            </div>
          }
        />
      </div>

      {/*
        The rail runs to the edge of the screen but starts where the heading
        above it starts: the gutter is the container's own, worked out from the
        width of the section rather than of the window, which counts the
        scrollbar.
      */}
      <ul
        ref={rail}
        aria-busy={isPending}
        className="no-scrollbar mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-px-4 px-4 pb-1 sm:scroll-px-6 sm:px-6 lg:mt-12 lg:scroll-px-[max(2rem,calc((100%-80rem)/2+2rem))] lg:px-[max(2rem,calc((100%-80rem)/2+2rem))]"
      >
        {isPending
          ? Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className={`${CARD} text-champagne`}>
                <Skeleton className="aspect-[4/5] w-full rounded-xl" />
                <Skeleton className="mt-5 h-6 w-3/4" />
                <Skeleton className="mt-3 h-4 w-1/2" />
                <Skeleton className="mt-3 h-5 w-1/3" />
              </li>
            ))
          : sets.map((set) => (
              <li key={set.id} className={CARD}>
                <Link
                  to="/products/$slug"
                  params={{ slug: set.slug }}
                  className="group flex h-full flex-col rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
                >
                  <div className="aspect-[4/5] overflow-hidden rounded-xl bg-primary-deep">
                    <img
                      {...responsiveImage(
                        set.images[0] ?? "",
                        [400, 600, 900],
                        "(min-width: 640px) 320px, 272px",
                      )}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                    />
                  </div>
                  <h3 className="mt-5 type-sub text-ivory transition-colors group-hover:text-gold">
                    {set.name}
                  </h3>
                  <SpecLine product={set} className="mt-2 text-champagne/75" />
                  {/* Pushed to the foot, so the prices sit on one line across. */}
                  <p className="nums mt-auto pt-3 text-base font-semibold text-gold-light">
                    <bdi>{formatPKR(set.salePricePkr ?? set.pricePkr)}</bdi>
                  </p>
                </Link>
              </li>
            ))}
      </ul>
    </section>
  );
}
