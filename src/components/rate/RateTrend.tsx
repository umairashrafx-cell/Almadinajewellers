import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { dateLocale, ltr, useLang } from "@/lib/i18n";
import {
  TREND_BOX,
  TREND_BOX_NARROW,
  TREND_WINDOWS,
  nearestDot,
  summariseTrend,
  trendGeometry,
  trendWindow,
  type TrendWindow,
} from "@/lib/rate-trend";
import { fetchKaratSeries, formatRateDate, type RatePoint } from "@/lib/rates";
import { useSlidingPill } from "@/lib/sliding-pill";
import { useT } from "@/lib/strings/site";
import { formatPKR } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * What the shop's own 22K rate has done, drawn.
 *
 * The page already prints the last ten days as a table underneath this. A
 * table answers "what was it on Tuesday"; this answers "which way is it
 * going", which is the question a customer deciding whether to buy this week
 * actually has, and the one thing the national rate aggregators cannot show
 * for this counter because they do not keep this counter's figures.
 *
 * Seeded from the loader, so the whole quarter is in the server's HTML: the
 * figures are the point of the page, and a chart that arrives after paint is
 * a chart no crawler ever reads.
 *
 * 22K because that is the rate the catalogue prices against and the one the
 * board leads with. Drawing all five karats would be four more lines of the
 * same shape, since they move together by definition -- they are struck from
 * one figure.
 */

/**
 * Whether this is a phone, so the chart can be drawn in the box that suits it.
 *
 * False on the server and in the first render, which is what hydration needs
 * -- and the right way round in any case: the wide chart is the one in the
 * HTML, and the one a crawler reads.
 */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const query = globalThis.matchMedia?.("(max-width: 639px)");
    if (!query) return undefined;

    const read = () => setNarrow(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  return narrow;
}

/** The karat the chart follows. See above: the others are this one, scaled. */
const KARAT = "22K";

/** How much history the chart will ask for. A year of counter days. */
export const TREND_DAYS = 365;

/** One chart on the page, so one fixed gradient id will do. */
const FILL_ID = "rate-trend-fill";

export function RateTrend({ initial }: { initial: ReadonlyArray<RatePoint> }) {
  const t = useT();
  const lang = useLang();

  const { data } = useQuery({
    queryKey: ["gold-rate-series", KARAT, TREND_DAYS],
    queryFn: () => fetchKaratSeries(KARAT, TREND_DAYS),
    staleTime: 5 * 60 * 1000,
    initialData: initial as RatePoint[],
  });

  const series = useMemo(() => trendWindow(data ?? [], 0), [data]);

  /*
   * The widest window the board can actually fill, so the control never
   * offers "90 days" to a shop that has published forty. The last choice is
   * everything held, and it only appears once it would show more than ninety.
   */
  const windows = useMemo(
    () => TREND_WINDOWS.filter((w) => (w === 0 ? series.length > 90 : series.length >= w)),
    [series.length],
  );

  const [asked, setAsked] = useState<TrendWindow>(30);
  const window = windows.includes(asked) ? asked : (windows.at(-1) ?? 0);

  const box = useNarrow() ? TREND_BOX_NARROW : TREND_BOX;
  const points = useMemo(() => trendWindow(series, window), [series, window]);
  const summary = useMemo(() => summariseTrend(points), [points]);
  const geometry = useMemo(() => trendGeometry(points, box), [points, box]);

  const { railRef, pillStyle } = useSlidingPill<HTMLDivElement>(`${window}:${lang}`);

  /* The day under the pointer, by index, or none. */
  const [here, setHere] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (!summary || !geometry) {
    return <p className="mt-8 text-sm text-warmgrey">{t("ratePage.trendThin")}</p>;
  }

  const shown = here === null ? null : (geometry.dots[here] ?? null);
  const last = geometry.dots[geometry.dots.length - 1]!;
  const rising = summary.change >= 0;

  /** The day a point on the chart is nearest, in the chart's own units. */
  const read = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;

    const x = ((clientX - rect.left) / rect.width) * box.w;
    const dot = nearestDot(geometry.dots, x);
    setHere(dot ? geometry.dots.indexOf(dot) : null);
  };

  const shortDay = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(dateLocale(lang), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

  return (
    <div className="mt-10 rounded-[20px] border border-gold/25 bg-white/70 p-4 shadow-[var(--shadow-lift)] sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.2em] text-warmgrey uppercase">
            {t("ratePage.trendEyebrow", { karat: KARAT })}
          </p>
          <p className="nums mt-1 font-display text-3xl font-light text-primary">
            {ltr(formatPKR(summary.last.perTola))}
            <span className="ms-2 text-sm text-warmgrey">{t("ratePage.perTola")}</span>
          </p>
        </div>

        {/* The same control, in the same metal, as the units on the markets
            board further up this page. */}
        <div
          ref={railRef}
          role="tablist"
          aria-label={t("ratePage.trendRange")}
          className="rate-seg relative grid auto-cols-fr grid-flow-col gap-px rounded-[2px] p-px"
        >
          {pillStyle && (
            <span
              aria-hidden
              className="rate-seg-pill pointer-events-none absolute top-px bottom-px left-0 rounded-[1px]"
              style={pillStyle}
            />
          )}

          {windows.map((choice) => (
            <button
              key={choice}
              type="button"
              role="tab"
              aria-selected={window === choice}
              onClick={() => setAsked(choice)}
              data-here={window === choice}
              className={cn(
                "relative z-10 rounded-[1px] px-3 py-2 text-xs font-semibold tracking-wide whitespace-nowrap transition-colors sm:px-4",
                window === choice ? "text-rate-ivory" : "text-rate-ink/70 hover:text-rate-emerald",
              )}
            >
              {/* "30 days" wraps onto two lines in a four-across track on a
                  phone, and a control that changes height as it is pressed is
                  worse than a shorter word. */}
              {choice === 0 ? (
                t("ratePage.winAll")
              ) : (
                <>
                  <span className="sm:hidden">{choice}</span>
                  <span className="hidden sm:inline">{t("ratePage.winDays", { n: choice })}</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      {/*
        Left to right in Urdu as well. The x axis is time and the figures on
        it are Latin digits; turned around, the chart would say the rate fell
        where it rose, which is the one thing a picture must never do.
      */}
      <div className="relative mt-5" dir="ltr">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${box.w} ${box.h}`}
          className="h-auto w-full touch-pan-y select-none"
          role="img"
          aria-label={t("ratePage.trendAlt", {
            karat: KARAT,
            n: points.length,
            from: formatRateDate(summary.first.date, lang),
            to: formatRateDate(summary.last.date, lang),
          })}
          onPointerMove={(e) => read(e.clientX)}
          onPointerDown={(e) => read(e.clientX)}
          onPointerLeave={() => setHere(null)}
        >
          <g className="text-gold-deep">
            <defs>
              {/* The brighter metal for the wash, not the deep gold the line
                  is drawn in: a quarter of #8A6A18 over cream is olive. */}
              <linearGradient id={FILL_ID} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C9A24A" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#C9A24A" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* The rules, and the rupees they stand for. Hairlines in the
                metal; the figures in ink, because gold cannot carry eleven
                pixels of text on cream. */}
            {geometry.grid.map((rule) => (
              <g key={rule.value}>
                <line
                  x1={box.left}
                  y1={rule.y}
                  x2={box.right}
                  y2={rule.y}
                  stroke="currentColor"
                  strokeOpacity="0.18"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />
                <text
                  x={box.axisX}
                  y={rule.y + 4}
                  textAnchor="end"
                  className="fill-warmgrey text-[13px]"
                >
                  {rule.value.toLocaleString("en-US")}
                </text>
              </g>
            ))}

            <path d={geometry.area} fill={`url(#${FILL_ID})`} stroke="none" />
            <path
              d={geometry.line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Where the line ends: today, or the last morning published. */}
            <circle cx={last.x} cy={last.y} r="9" fill="currentColor" fillOpacity="0.16" />
            <circle
              cx={last.x}
              cy={last.y}
              r="4"
              fill="currentColor"
              stroke="#FFFFFF"
              strokeWidth="2"
            />

            {/* The day under the pointer. */}
            {shown ? (
              <g>
                <line
                  x1={shown.x}
                  y1={box.top - 6}
                  x2={shown.x}
                  y2={box.bottom}
                  stroke="currentColor"
                  strokeOpacity="0.45"
                  strokeWidth="1"
                />
                <circle
                  cx={shown.x}
                  cy={shown.y}
                  r="5"
                  fill="currentColor"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            ) : null}

            {geometry.days.map((tick) => (
              <text
                key={tick.date}
                x={tick.x}
                y={box.dayY}
                textAnchor={
                  tick.x <= box.left + 1 ? "start" : tick.x >= box.right - 1 ? "end" : "middle"
                }
                className="fill-warmgrey text-[13px]"
              >
                {shortDay(tick.date)}
              </text>
            ))}
          </g>
        </svg>

        {/* The reading, over the chart rather than inside it: an HTML label
            can be set in the page's own type at the page's own size, where an
            SVG one is scaled with the drawing. */}
        {shown ? (
          <div
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-gold/30 bg-ivory/95 px-3 py-2 text-center shadow-sm"
            style={{ left: `${Math.min(88, Math.max(12, (shown.x / box.w) * 100))}%` }}
          >
            <p className="nums text-sm font-semibold text-primary">
              {ltr(formatPKR(shown.point.perTola))}
            </p>
            <p className="nums mt-0.5 text-[11px] text-warmgrey">
              {formatRateDate(shown.point.date, lang)}
            </p>
          </div>
        ) : null}
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Figure
          label={t("ratePage.trendChange")}
          value={`${rising ? "+" : "\u2212"}${formatPKR(Math.abs(summary.change))}`}
          note={`${rising ? "\u25b2" : "\u25bc"} ${Math.abs(summary.pct).toFixed(1)}%`}
          tone={summary.change === 0 ? "flat" : rising ? "up" : "down"}
        />
        <Figure
          label={t("ratePage.trendHigh")}
          value={formatPKR(summary.high.perTola)}
          note={formatRateDate(summary.high.date, lang)}
        />
        <Figure
          label={t("ratePage.trendLow")}
          value={formatPKR(summary.low.perTola)}
          note={formatRateDate(summary.low.date, lang)}
        />
        <Figure
          label={t("ratePage.trendAverage")}
          value={formatPKR(Math.round(summary.average))}
          note={t("ratePage.trendDays", { n: points.length })}
        />
      </dl>
    </div>
  );
}

/** One of the four figures under the chart. */
function Figure({
  label,
  value,
  note,
  tone = "flat",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "up" | "down" | "flat";
}) {
  return (
    <div className="rounded-xl bg-champagne/25 px-3.5 py-3 ring-1 ring-gold/15">
      <dt className="text-[10px] font-semibold tracking-[0.18em] text-warmgrey uppercase">
        {label}
      </dt>
      <dd
        className={cn(
          "nums mt-1 font-display text-lg leading-tight font-light",
          tone === "up" ? "text-primary" : tone === "down" ? "text-destructive" : "text-ink",
        )}
        dir="ltr"
      >
        {value}
      </dd>
      <dd className="nums mt-0.5 text-[11px] text-warmgrey" dir="ltr">
        {note}
      </dd>
    </div>
  );
}
