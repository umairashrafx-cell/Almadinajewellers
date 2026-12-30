import { useQuery } from "@tanstack/react-query";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/TextLink";
import { whatsappLink } from "@/lib/site";
import {
  FALLBACK_SNAPSHOT,
  rateBoard,
  fetchRateSnapshot,
  formatRateStamp,
  type RateSnapshot,
} from "@/lib/rates";
import { metalLabel } from "@/lib/strings/shared";
import { useT } from "@/lib/strings/site";
import { cn } from "@/lib/utils";

/**
 * Dark green band with today's per-gram and per-tola rates.
 *
 * Rates come from the gold_rates table — nothing here is hardcoded. If the
 * query fails the band still renders, on fallback figures and without a date,
 * because an empty band on the homepage looks worse than a dated one.
 *
 * While the query is still in flight the figures are skeletons rather than
 * those fallbacks. Showing a plausible number that silently changes a moment
 * later is the one failure this band cannot afford: the whole argument of the
 * page is that our prices are checkable. The karat labels are fixed, so they
 * stay, and only the numbers load in.
 */
export function GoldRateStrip({ initial }: { initial?: RateSnapshot | undefined }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ["gold-rates"],
    queryFn: fetchRateSnapshot,
    // Rates change once a day; no need to refetch on every mount.
    staleTime: 5 * 60 * 1000,
    /*
     * Optional, because /hallmarking renders this band too and loads nothing
     * for it. Where a loader does supply the snapshot the figures are real
     * from the first paint rather than skeletons — which is the behaviour the
     * comment above asks for, now that it can be had without guessing.
     */
    initialData: initial,
  });

  const snapshot = data ?? FALLBACK_SNAPSHOT;
  const board = rateBoard(snapshot);
  const t = useT();
  const stamp = snapshot.date
    ? t("home.updated", { stamp: formatRateStamp(snapshot, t.lang) })
    : t("home.indicative");

  const note = (
    <>
      {t("home.rateNote")}
      {isError && t("home.rateFailed")}
    </>
  );
  const links = (
    <div className="flex flex-wrap gap-x-8 gap-y-1">
      <TextLink to="/gold-rate-in-mandi-bahauddin-today" tone="light">
        {t("home.fullTable")}
      </TextLink>
      <TextLink href={whatsappLink(t("home.confirmWaMsg"))} tone="light">
        {t("home.confirmWa")}
      </TextLink>
    </div>
  );
  const cell = "nums py-4 text-end sm:py-5";

  return (
    <section className="section-y bg-primary">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
        <div className="lg:col-span-5">
          <SectionHeading title={t("home.liveRate")} tone="light" />
          {/*
            The dot is decoration: the heading and the stamp already say these
            are today's figures. It is here because a column of numbers with no
            sign of life reads as a number somebody typed in once.
          */}
          <p className="nums mt-4 flex items-center gap-2.5 text-sm text-champagne/85">
            <span className="live-dot text-gold" aria-hidden="true" />
            {isPending ? t("home.loadingRates") : stamp}
          </p>
          <p className="mt-6 hidden max-w-[48ch] text-base leading-relaxed text-champagne/80 lg:block">
            {note}
          </p>
          <div className="mt-6 hidden lg:block">{links}</div>
        </div>

        <Reveal className="lg:col-span-7">
          <table className="w-full text-start" aria-busy={isPending}>
            <caption className="sr-only">{t("home.liveRate")}, PKR</caption>
            <thead>
              <tr className="border-b border-gold/40 text-[13px] text-champagne/75">
                <th scope="col" className="pb-3 text-start font-medium">
                  {t("home.rate")}
                </th>
                <th scope="col" className="pb-3 text-end font-medium">
                  {t("home.perGram")}
                </th>
                <th scope="col" className="pb-3 text-end font-medium">
                  {t("home.perTola")}
                </th>
              </tr>
            </thead>
            <tbody>
              {(isPending ? rateBoard(undefined) : board).map((row) => (
                <tr key={row.karat} className="border-b border-gold/15 last:border-0">
                  {/* Same lockup as the full board: the trade name reads first,
                      the purity settles it. */}
                  <th scope="row" className="py-4 text-start font-normal sm:py-5">
                    <span className="block text-[17px] font-medium text-ivory sm:inline sm:text-xl">
                      {t.lang === "ur" ? metalLabel(row.karat, row.name, t.lang) : row.name}
                    </span>
                    <bdi className="nums text-[13px] text-champagne/75 sm:ms-2.5 sm:text-sm">
                      {row.mark}
                    </bdi>
                  </th>
                  <td className={cn(cell, "text-[15px] text-champagne/85 sm:text-lg")}>
                    {isPending ? (
                      <Skeleton className="ms-auto h-5 w-16" />
                    ) : (
                      (row.rate?.perGram.toLocaleString("en-US") ?? "—")
                    )}
                  </td>
                  {/* The tola figure carries the weight: it is the one quoted
                      across the counter. */}
                  <td className={cn(cell, "text-lg font-semibold text-ivory sm:text-2xl")}>
                    {isPending ? (
                      <Skeleton className="ms-auto h-6 w-24" />
                    ) : (
                      (row.rate?.perTola.toLocaleString("en-US") ?? "—")
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>

        {/* On a phone the figures come first and the words after them. */}
        <div className="lg:hidden">
          <p className="text-[15px] leading-relaxed text-champagne/80">{note}</p>
          <div className="mt-3">{links}</div>
        </div>
      </div>
    </section>
  );
}
