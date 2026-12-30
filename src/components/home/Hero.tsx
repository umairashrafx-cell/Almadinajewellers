import { useQuery } from "@tanstack/react-query";

import heroMotionPoster from "@/assets/video/hero-motion-poster.webp";
import { HeroMotion } from "@/components/home/HeroMotion";
import { ActionLink } from "@/components/ui/ActionButton";
import { TextLink } from "@/components/ui/TextLink";
import { fetchRateSnapshot, formatRateStamp, rateBoard, type RateSnapshot } from "@/lib/rates";
import { metalLabel } from "@/lib/strings/shared";
import { useT } from "@/lib/strings/site";

/**
 * The front door: the house's promise beside the film, with today's rate under
 * it.
 *
 * One picture. The film stands to the end of the row on a landscape screen,
 * behind a half arch, and over the headline on an upright one; there used to be
 * a second photograph behind it and the two competed for the same glance.
 */
export function Hero({ rates }: { rates?: RateSnapshot | undefined }) {
  const t = useT();
  return (
    <section className="relative isolate -mt-[var(--header-h)] overflow-hidden bg-primary-deep">
      <div className="relative h-[54svh] min-h-[22rem] overflow-hidden landscape:absolute landscape:inset-y-0 landscape:end-0 landscape:h-auto landscape:min-h-0 landscape:w-[44%] landscape:rounded-ss-[min(46vh,26rem)]">
        {/*
          The film's own first frame, and the largest thing on screen when the
          page opens, so it is fetched at high priority; the film draws over it
          once it plays. Decorative: the headline says what the page is.
        */}
        <img
          src={heroMotionPoster}
          alt=""
          width={720}
          height={1280}
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <HeroMotion />
        {/* Room at the top for the header to be read, and at the foot of the
            upright picture for the headline that overlaps it. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,oklch(0.16_0.035_160/0.72)_0%,transparent_26%)] portrait:bg-[linear-gradient(to_bottom,oklch(0.16_0.035_160/0.72)_0%,transparent_30%,transparent_52%,var(--primary-deep)_100%)]"
        />
      </div>

      <div className="relative mx-auto flex max-w-7xl flex-col justify-end px-4 pb-10 portrait:-mt-20 sm:px-6 lg:px-8 landscape:min-h-[min(calc(100svh-2.25rem),54rem)] landscape:pb-12 landscape:pt-[calc(var(--header-h)+3rem)]">
        <div className="rise-in landscape:max-w-[52%]">
          <h1 className="type-hero text-ivory">{t("shop.tagline")}</h1>
          <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-champagne/85 lg:mt-7 lg:text-lg">
            {t("home.heroLead")}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:mt-9">
            <ActionLink href="#categories" className="sm:h-12 sm:px-8">
              {t("home.explore")}
            </ActionLink>
            <ActionLink variant="ghostLight" href="/bridal#consultation" className="sm:h-12">
              {t("home.bookBridal")}
            </ActionLink>
          </div>
          <TodaysRate initial={rates} />
        </div>
      </div>
    </section>
  );
}

/**
 * What the counter is charging this morning, on the first screen.
 *
 * It is the one thing here no other jeweller's front page says, and the reason
 * a returning customer opens the site. Per tola, because that is how the rate
 * is quoted across the counter. Absent rather than guessed when the day's rate
 * could not be read.
 */
function TodaysRate({ initial }: { initial?: RateSnapshot | undefined }) {
  const t = useT();
  const { data: snapshot } = useQuery({
    queryKey: ["gold-rates"],
    queryFn: fetchRateSnapshot,
    staleTime: 5 * 60 * 1000,
    initialData: initial,
  });
  const gold = rateBoard(snapshot).filter((row) => row.karat !== "999" && row.rate);
  if (!snapshot?.date || gold.length === 0) return null;

  return (
    <div className="mt-9 border-t border-gold/35 pt-5 lg:mt-14">
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <h2 className="flex items-center gap-2.5 font-sans text-sm font-medium text-champagne">
          <span className="live-dot text-gold" aria-hidden="true" />
          {t("home.todayRates")}
        </h2>
        <TextLink to="/gold-rate-in-mandi-bahauddin-today" tone="light" className="text-sm">
          {t("home.fullTable")}
        </TextLink>
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-x-4 sm:gap-x-8">
        {gold.map((row) => (
          <div key={row.karat}>
            <dt className="text-[13px] text-champagne/75">
              {t.lang === "ur" ? metalLabel(row.karat, row.name, t.lang) : row.name}{" "}
              <bdi>{row.mark}</bdi>
            </dt>
            <dd className="nums mt-1 text-[17px] font-semibold text-ivory sm:text-2xl sm:font-medium">
              <bdi>
                <span className="text-[0.7em] font-normal text-champagne/75">Rs. </span>
                {row.rate!.perTola.toLocaleString("en-US")}
              </bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="nums mt-3 text-[13px] text-champagne/70">
        {t("home.updated", { stamp: formatRateStamp(snapshot, t.lang) })}
      </p>
    </div>
  );
}
