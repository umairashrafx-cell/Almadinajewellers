import { useEffect, useState } from "react";

import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { PageHero } from "@/components/page/PageHero";
import { ActionLink } from "@/components/ui/ActionButton";
import { ButtonIcon } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TextLink } from "@/components/ui/TextLink";
import { InternationalRates } from "@/components/rate/InternationalRates";
import { GoldRateBoard } from "@/components/rate/GoldRateBoard";
import { RateTrend, TREND_DAYS } from "@/components/rate/RateTrend";
import { GoldValueCalculator } from "@/components/sell/GoldValueCalculator";

import {
  GOLD_KARATS,
  rateBoard,
  TOLA_IN_GRAMS,
  fetchKaratSeries,
  fetchRateHistory,
  fetchRateSnapshot,
  formatRateDate,
  formatRateStamp,
  goldOnly,
  rateFor,
  type RatePoint,
  type RateSnapshot,
} from "@/lib/rates";
import { fetchMarketSnapshot } from "@/lib/markets";
import { SITE, whatsappLink } from "@/lib/site";
import { rateShareMessage, shareOnWhatsApp } from "@/lib/share";
import { renderRateCard } from "@/lib/share-card";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { CopyTextButton } from "@/components/ui/CopyTextButton";
import { RomanUrduAnswers } from "@/components/page/RomanUrduAnswers";
import { useSlidingPill } from "@/lib/sliding-pill";
import { cn } from "@/lib/utils";
import { RateAlerts } from "@/components/app/RateAlerts";
import { RATE_ANSWERS } from "@/lib/roman-urdu";
import { useT } from "@/lib/strings/site";

export const Route = createFileRoute("/gold-rate-in-mandi-bahauddin-today")({
  /*
   * Loaded server-side: this page is the recurring-traffic magnet in this
   * market, so the rates have to be in the HTML, not fetched after paint.
   *
   * The history and the world markets board are here for the same reason the
   * board is. This page competes with national rate aggregators that publish a
   * derived number for every city; what it has that they do not is the shop's
   * own counter rate, a dated record of it, and the international context
   * beside it. Each of those was once fetched in the browser, so the page that
   * reached a crawler was the half of it that looks like everybody else's.
   *
   * Neither is allowed to fail the page. The shop's own board is the part that
   * matters, and it is already in hand by the time these settle.
   */
  loader: async () => {
    const [snapshot, history, series, markets] = await Promise.all([
      fetchRateSnapshot(),
      fetchRateHistory(10).catch(() => []),
      /* A year of the 22K rate for the chart. One figure a day, so the whole
         quarter costs less to send than a photograph of it would. */
      fetchKaratSeries("22K", TREND_DAYS).catch(() => []),
      /*
       * The world markets board. Null rather than a throw: it is reference
       * material beside the shop's own figures, and the section removes itself
       * when there is nothing to show — see InternationalRates.
       */
      fetchMarketSnapshot().catch((e: unknown) => {
        console.error("[gold-rate] market snapshot unavailable", e);
        return null;
      }),
    ]);
    return { snapshot, history, series, markets };
  },
  head: ({ loaderData }) => {
    const snapshot = loaderData?.snapshot;
    const gold = snapshot ? goldOnly(snapshot) : [];
    const k22 = gold.find((r) => r.karat === "22K");
    const stamp = snapshot?.date ? formatRateDate(snapshot.date) : "today";

    const title = `Gold Rate in Mandi Bahauddin — Piece, Pathor, Jewellery & Silver · ${SITE.name}`;
    const description = k22
      ? `Gold rate in Mandi Bahauddin ${stamp}: jewellery gold (22k) Rs. ${k22.perTola.toLocaleString("en-US")} per tola, Rs. ${k22.perGram.toLocaleString("en-US")} per gram. Piece, pathor, jewellery and silver rates, with a gram-to-rupee calculator.`
      : "Today's piece, pathor, jewellery and silver rates in Mandi Bahauddin, per tola and per gram in PKR, with a gold value calculator.";

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}/gold-rate-in-mandi-bahauddin-today` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}/gold-rate-in-mandi-bahauddin-today` }],
    };
  },
  component: GoldRatePage,
  errorComponent: RateError,
});

type RateView = "local" | "international";

/**
 * Which half of the page you are looking at.
 *
 * The page had grown to two pages' worth of reading stacked in one column:
 * the counter's own board, the calculator and the ten-day history, and then
 * the world markets, the week's releases and the Fed. A customer asking what
 * a tola costs today scrolled past none of it; anybody after the context
 * scrolled past all of it. The shop asked for a switch, so the two halves
 * take turns.
 *
 * The lozenge is the one the markets board and the rate chart further down
 * already use, so the page has one idea of what a choice looks like.
 */
function RateViewSwitch({ view, onChange }: { view: RateView; onChange: (to: RateView) => void }) {
  const t = useT();
  const { railRef, pillStyle } = useSlidingPill<HTMLDivElement>(`${view}:${t.lang}`);

  const choices: ReadonlyArray<{ id: RateView; label: string }> = [
    { id: "local", label: t("ratePage.viewLocal") },
    { id: "international", label: t("ratePage.viewIntl") },
  ];

  return (
    <div className="mx-auto flex max-w-7xl justify-center px-4 pt-10 sm:px-6 lg:px-8">
      <div
        ref={railRef}
        role="group"
        aria-label={t("ratePage.viewSwitch")}
        className="rate-seg relative grid grid-cols-2 gap-px rounded-full p-px"
      >
        {pillStyle && (
          <span
            aria-hidden
            className="rate-seg-pill pointer-events-none absolute top-px bottom-px left-0 rounded-full"
            style={pillStyle}
          />
        )}

        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={view === choice.id}
            onClick={() => onChange(choice.id)}
            /* What the track measures the lozenge against. */
            data-here={view === choice.id}
            className={cn(
              "relative z-10 min-w-[7.5rem] cursor-pointer rounded-full px-6 py-2.5 text-sm font-semibold transition-colors",
              view === choice.id ? "text-rate-ivory" : "text-rate-ink/70 hover:text-rate-emerald",
              // Readable in the page as served, before the lozenge is measured.
              view === choice.id && !pillStyle && "bg-rate-emerald",
            )}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function GoldRatePage() {
  const { snapshot, history, series, markets } = Route.useLoaderData();
  const gold = goldOnly(snapshot);
  const board = rateBoard(snapshot);
  // One message behind Copy and WhatsApp, so the two can never differ.
  const t = useT();
  const rateText = rateShareMessage(snapshot, t.lang);

  const [view, setView] = useState<RateView>("local");

  /*
   * The counter's own rate is what the page is for, so it opens on it -- but
   * #international-rates was already an anchor on this page before the switch
   * existed, and a link to it that landed on a hidden section would be a link
   * that quietly stopped working.
   */
  useEffect(() => {
    if (window.location.hash === "#international-rates") setView("international");
  }, []);

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <main>
        <PageHero
          title={t("ratePage.title")}
          intro={t("ratePage.lead")}
          home={t("crumb.home")}
          trail={[{ name: t("crumb.goldRate"), path: "/gold-rate-in-mandi-bahauddin-today" }]}
        >
          <p className="nums flex items-center gap-2.5 text-[15px] font-medium text-ink">
            <span className="live-dot text-gold-deep" aria-hidden="true" />
            {snapshot.date
              ? t("home.updated", { stamp: formatRateStamp(snapshot, t.lang) })
              : t("home.indicative")}
          </p>
        </PageHero>

        <RateViewSwitch view={view} onChange={setView} />

        {/*
          Both halves are rendered whichever is showing, and the one you are
          not on is hidden with the attribute rather than left out.
          `open ? ... : null` would take it out of the page's HTML, and this
          page is server-rendered precisely so a crawler reads all of it --
          the ten-day history and the week's releases included. The plain
          wrappers are what make `hidden` work: a `section-y` child sets no
          display, but a grid or flex class on the wrapper itself would beat
          the attribute.
        */}
        <div hidden={view !== "local"}>
          {/* Rate table */}
          <section className="section-first mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            {/*
            The board itself, not a table of it.

            Introduced in full, wordmark and creed included, at the shop's
            asking. It repeats the page heading above, which is the trade: the
            board reads as a complete object — the same one that goes out on
            WhatsApp — rather than as a fragment of the page around it.
          */}
            <Reveal>
              <GoldRateBoard snapshot={snapshot} />
            </Reveal>

            <Reveal delay={80}>
              <p className="mt-6 max-w-2xl text-sm leading-relaxed text-warmgrey">
                {t("ratePage.tolaNote", { grams: TOLA_IN_GRAMS })}
              </p>
              {/*
              Four actions: the row wraps rather than squeezing each label onto
              two lines.
            */}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:[&>*]:whitespace-nowrap max-sm:[&>span]:w-full">
                {/* Share first: this is the page the shop forwards every morning. */}
                <ActionLink
                  href={shareOnWhatsApp(rateText)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ButtonIcon tone="onGold">
                    <WhatsAppIcon className="h-4 w-4" />
                  </ButtonIcon>
                  {t("ratePage.share")}
                </ActionLink>
                <CopyTextButton text={rateText} label={t("ratePage.copy")} />
                {/*
                The same board as a picture, for a status or a broadcast list
                where nobody reads a table.
              */}
                {/*
                The caption is the address and nothing else. Every figure is
                already in the picture, and a message that repeats them arrives
                as a wall of text under an image that had already said it.
              */}
                <ShareCardButton
                  className="w-full sm:w-auto"
                  render={() => renderRateCard(snapshot)}
                  title={t("ratePage.cardTitle")}
                  text={`${SITE.origin}/gold-rate-in-mandi-bahauddin-today`}
                  filename={`al-madina-gold-rate-${snapshot.date}.jpg`}
                />
                <ActionLink
                  variant="outline"
                  href={whatsappLink(t("home.confirmWaMsg"))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("home.confirmWa")}
                </ActionLink>
              </div>

              {/* In the app only: an offer to send tomorrow's rate. */}
              <RateAlerts />
            </Reveal>
          </section>

          <Calculator snapshot={snapshot} />
          <RateHistory initial={history} series={series} />
        </div>

        {/*
          The world markets board, the week's releases and the Fed — the app's
          International tab, on the page. It used to sit last, under everything
          the counter sells against, as the context behind it; now it is the
          other half of the switch, which is the same idea with the scrolling
          taken out.
        */}
        <div hidden={view !== "international"}>
          <InternationalRates initial={markets} />
        </div>

        <RomanUrduAnswers answers={RATE_ANSWERS} />
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

/**
 * Grams or tola in, estimated metal value out.
 *
 * The sell page's calculator on the board's side of the counter: the same
 * layout and arithmetic, valued at the rates published above rather than the
 * buying rate.
 */
function Calculator({ snapshot }: { snapshot: RateSnapshot }) {
  const t = useT();
  return (
    <section id="calculator" className="section-y scroll-mt-24 bg-champagne/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading title={t("ratePage.calcTitle")} description={t("ratePage.calcLead")} />

        <GoldValueCalculator snapshot={snapshot} side="buy" />

        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink/80">
          {t("ratePage.calcNote")}
        </p>
        <p className="mt-4">
          <TextLink to="/zakat-calculator">{t("ratePage.zakat")}</TextLink>
        </p>
      </div>
    </section>
  );
}

/**
 * Recent published days. Renders nothing until a second day exists.
 *
 * Seeded from the loader, so the dated record is in the server's HTML. It is
 * the part of this page the rate aggregators cannot reproduce — they publish
 * today derived from a national figure, not what this counter charged on each
 * of the last ten mornings — and it was the part a crawler never saw.
 */
function RateHistory({
  initial,
  series,
}: {
  initial: RateSnapshot[];
  /** The 22K rate over the year, for the chart. See RateTrend. */
  series: RatePoint[];
}) {
  const { data } = useQuery({
    queryKey: ["gold-rate-history"],
    queryFn: () => fetchRateHistory(10),
    staleTime: 5 * 60 * 1000,
    initialData: initial,
  });

  const history = (data ?? []).filter((s) => s.rates.length > 0);
  const t = useT();
  if (history.length < 2) return null;

  return (
    <section className="section-y mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <SectionHeading title={t("ratePage.recent")} description={t("ratePage.perTolaPkr")} />

      <RateTrend initial={series} />

      <h3 className="mt-12 font-sans text-base font-semibold text-ink">{t("ratePage.lastTen")}</h3>

      {/* Four figures across a phone: the date gives up its year and the
          figures their padding before anything is pushed out of sight. */}
      <table className="mt-3 w-full table-fixed text-start">
        <thead>
          <tr className="border-b border-gold/60 text-[13px] text-warmgrey">
            <th scope="col" className="w-[28%] py-3 text-start font-medium">
              {t("ratePage.date")}
            </th>
            {GOLD_KARATS.map((k) => (
              <th key={k} scope="col" className="py-3 text-end font-medium">
                <bdi>{k}</bdi>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {history.map((day) => (
            <tr key={day.date} className="border-b border-gold/20">
              <th
                scope="row"
                className="py-3.5 pe-2 text-start text-[13px] font-medium text-ink sm:text-[15px]"
              >
                {/* Ten days running need no year on a phone. */}
                <span className="sm:hidden">
                  {formatRateDate(day.date, t.lang).replace(/[\s,،]*\d{4}$/, "")}
                </span>
                <span className="hidden sm:inline">{formatRateDate(day.date, t.lang)}</span>
              </th>
              {GOLD_KARATS.map((k) => {
                const rate = rateFor(day, k);
                return (
                  <td key={k} className="nums py-3.5 text-end text-[13px] text-ink sm:text-[15px]">
                    {rate ? rate.perTola.toLocaleString("en-US") : "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function RateError() {
  const t = useT();
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />
      <div className="section-y mx-auto max-w-2xl px-4 text-center">
        <h1 className="type-title text-primary">{t("ratePage.errorTitle")}</h1>
        <p className="mt-4 text-base leading-relaxed text-warmgrey">{t("ratePage.errorBody")}</p>
        <ActionLink
          className="mt-10"
          href={whatsappLink(t("home.confirmWaMsg"))}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("nf.ask")}
        </ActionLink>
      </div>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
