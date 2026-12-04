import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE, whatsappLink } from "@/lib/site";
import {
  FALLBACK_SNAPSHOT,
  RATE_BOARD,
  rateBoard,
  fetchRateSnapshot,
  formatRateStamp,
  goldOnly,
  type MetalRate,
  type RateSnapshot,
} from "@/lib/rates";
import { metalLabel } from "@/lib/strings/shared";
import { useT } from "@/lib/strings/site";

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

  return (
    <section className="section-y bg-primary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {/*
              The dot is decoration and is hidden from assistive technology:
              the heading and the stamp beside it already say that these are
              today's figures. It is here because a column of numbers with no
              sign of life reads as a number somebody typed in once, and these
              are the figures a visitor is checking against another board.
            */}
            <p className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.3em] text-gold">
              <span className="live-dot" aria-hidden="true" />
              {t("home.todayRates")}
            </p>
            <h2 className="mt-3 font-display text-[clamp(1.875rem,1.3rem+2.1vw,3.25rem)] font-light leading-[1.08] tracking-wide text-ivory">
              {t("home.liveRate")}
            </h2>
          </div>
          <p className="nums text-xs text-champagne/70">
            {isPending ? t("home.loadingRates") : `${stamp} · PKR`}
          </p>
        </Reveal>

        <Reveal
          delay={80}
          className="mt-10 overflow-x-auto border border-gold/25 bg-primary-deep/35 px-5 py-2 shadow-[0_30px_60px_-40px_rgb(0_0_0/0.8)] sm:px-8 sm:py-4"
        >
          <table className="w-full min-w-[420px] text-start">
            <thead>
              <tr className="border-b border-gold/40 text-[11px] uppercase tracking-[0.2em] text-champagne/70">
                <th scope="col" className="py-3 font-medium">
                  {t("home.rate")}
                </th>
                <th scope="col" className="py-3 text-end font-medium">
                  {t("home.perGram")}
                </th>
                <th scope="col" className="py-3 text-end font-medium">
                  {t("home.perTola")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isPending
                ? RATE_BOARD.map((row) => (
                    <tr key={row.karat} className="border-b border-gold/15">
                      <th scope="row" className="py-5 font-display text-2xl font-normal text-ivory">
                        {t.lang === "ur" ? metalLabel(row.karat, row.name, t.lang) : row.name}
                      </th>
                      <td className="py-5">
                        <Skeleton className="ms-auto h-4 w-20 bg-champagne/20" />
                      </td>
                      <td className="py-5">
                        <Skeleton className="ms-auto h-4 w-24 bg-champagne/20" />
                      </td>
                    </tr>
                  ))
                : board.map((row) => (
                    <tr
                      key={row.karat}
                      className="border-b border-gold/15 transition-colors duration-300 last:border-0 hover:bg-gold/5"
                    >
                      <th
                        scope="row"
                        className="py-5 font-display text-2xl font-normal text-ivory sm:text-[26px]"
                      >
                        {t.lang === "ur" ? metalLabel(row.karat, row.name, t.lang) : row.name}
                        {/* Same lockup as the full board: the trade name reads
                            first, the purity settles it. */}
                        <span className="nums ms-1.5 align-middle text-[10px] lowercase tracking-widest text-champagne/70">
                          {row.mark}
                        </span>
                      </th>
                      <td className="nums py-5 text-end text-base text-champagne">
                        {row.rate ? row.rate.perGram.toLocaleString("en-US") : "—"}
                      </td>
                      {/*
                        The tola figure carries the weight: it is the one
                        quoted across the counter, and it was set in the same
                        size and colour as everything beside it.
                      */}
                      <td className="nums py-5 text-end text-lg font-semibold text-ivory sm:text-xl">
                        {row.rate ? row.rate.perTola.toLocaleString("en-US") : "—"}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </Reveal>

        <p className="mt-8 max-w-xl text-xs leading-relaxed text-champagne/75">
          {t("home.rateNote")}
          {isError && t("home.rateFailed")}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3">
          <Link
            to="/gold-rate-in-mandi-bahauddin-today"
            className="inline-flex min-h-11 items-center text-[12px] font-semibold uppercase tracking-widest text-gold transition-colors hover:text-champagne"
          >
            <span className="border-b border-gold pb-1">{t("home.fullTable")}</span>
          </Link>
          <a
            href={whatsappLink(t("home.confirmWaMsg"))}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-[12px] font-semibold uppercase tracking-widest text-champagne/80 transition-colors hover:text-gold"
          >
            <span className="border-b border-gold/40 pb-1">{t("home.confirmWa")}</span>
          </a>
        </div>
        <span className="sr-only">{SITE.whatsappDisplay}</span>
      </div>
    </section>
  );
}
