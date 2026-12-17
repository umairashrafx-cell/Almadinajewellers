import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMemo, useRef, useState } from "react";

import { formatLedgerPKR } from "@/lib/customers";
import { dateLocale } from "@/lib/i18n";
import { ledgerDay } from "@/lib/pkt";
import { type PortfolioEntry, summarise } from "@/lib/portfolio";
import { fetchBoardHistory } from "@/lib/portfolio-account";
import {
  inWindow,
  pointGap,
  seriesGeometry,
  seriesWindows,
  shortRupees,
  trades,
  valueSeries,
  withToday,
} from "@/lib/portfolio-analytics";
import { nearestDot, TREND_BOX_NARROW, type TrendWindow } from "@/lib/rate-trend";
import { sellingRateFor, TOLA_IN_GRAMS, type RateSnapshot } from "@/lib/rates";
import { ledgerDayUrdu } from "@/lib/strings/ledger";

import { AstryxFrame, ScreenHeader } from "../components/AstryxFrame";
import { BOARD_HISTORY_KEY, useCached } from "../lib/cache";
import { useT } from "../lib/strings";

/*
 * My Gold Portfolio over time: the value chart, and what was bought and sold.
 *
 * Every figure is the library's (src/lib/portfolio-analytics.ts and
 * ./portfolio). This screen chooses what to show and in which words, and does
 * no arithmetic of its own.
 *
 * The board's history is kept on the phone the way the rest of the app keeps
 * its figures (lib/cache.ts), so the chart opens at once and still opens with
 * no signal; the board the dashboard is showing finishes it, so its last point
 * is the dashboard's figure.
 */

type T = ReturnType<typeof useT>;

/** The chart's box: the rate chart's phone box, so the same type comes out the same size. */
const BOX = TREND_BOX_NARROW;

const FILL_ID = "portfolio-value-fill";

function day(t: T, iso: string): string {
  return t.lang === "ur" ? ledgerDayUrdu(iso) : ledgerDay(iso);
}

function grams(t: T, g: number): string {
  return `${Number.isFinite(g) ? g.toFixed(3) : "—"} ${t.lang === "ur" ? "گرام" : "g"}`;
}

function signed(amount: number): string {
  const sign = amount > 0 ? "+ " : amount < 0 ? "− " : "";
  return `${sign}${formatLedgerPKR(Math.abs(amount))}`;
}

function percent(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}

function tone(value: number): string {
  return value > 0 ? "text-settled" : value < 0 ? "text-destructive" : "text-ink";
}

/** A rupee figure with its sign and colour, kept left to right in Urdu. */
function Signed({ amount, pct }: { amount: number; pct?: number | null }) {
  return (
    <span className={`nums ${tone(amount)}`} dir="ltr">
      {signed(amount)}
      {pct === null || pct === undefined ? null : ` (${percent(pct)})`}
    </span>
  );
}

export function PortfolioAnalyticsScreen(props: {
  entries: readonly PortfolioEntry[];
  board: RateSnapshot | undefined;
  onBack: () => void;
}) {
  return (
    <AstryxFrame>
      <Analytics {...props} />
    </AstryxFrame>
  );
}

function Analytics({ entries, board, onBack }: Parameters<typeof PortfolioAnalyticsScreen>[0]) {
  const t = useT();
  const history = useCached(BOARD_HISTORY_KEY, fetchBoardHistory);

  const now = useMemo(() => summarise(entries, board), [entries, board]);
  const traded = useMemo(() => trades(entries), [entries]);

  return (
    <VStack gap={6}>
      <ScreenHeader title={t("pf.analytics")} onBack={onBack} />

      {history.data ? (
        <Chart entries={entries} board={board} history={history.data} />
      ) : history.loading ? (
        <Text type="body" color="secondary">
          {t("pf.loading")}
        </Text>
      ) : (
        <VStack gap={3}>
          <Banner status="error" title={t("pf.unreachable")} />
          <Button label={t("kept.checkAgain")} variant="secondary" onClick={history.refresh} />
        </VStack>
      )}

      <VStack gap={3}>
        <Heading level={2}>{t("pfa.now")}</Heading>
        <MetadataList columns="single" label={{ position: "start", width: "38%" }}>
          <MetadataListItem label={t("pf.value")}>
            <Text type="inherit" hasTabularNumbers>
              {now.marketValuePkr === null ? "—" : formatLedgerPKR(now.marketValuePkr)}
              {now.estimated.length > 0 ? ` · ${t("pf.estimate")}` : ""}
            </Text>
          </MetadataListItem>
          <MetadataListItem label={t("pf.cost")}>
            <Text type="inherit" hasTabularNumbers>
              {formatLedgerPKR(now.costBasisPkr)}
            </Text>
          </MetadataListItem>
          <MetadataListItem label={t("pf.unrealised")}>
            {now.unrealisedPkr === null ? (
              "—"
            ) : (
              <Signed amount={now.unrealisedPkr} pct={now.returnPct} />
            )}
          </MetadataListItem>
          <MetadataListItem label={t("pf.realised")}>
            <Signed amount={now.realisedPkr} />
          </MetadataListItem>
        </MetadataList>
      </VStack>

      <VStack gap={3}>
        <Heading level={2}>{t("pfa.trading")}</Heading>
        <MetadataList columns="single" label={{ position: "start", width: "38%" }}>
          <MetadataListItem label={t("pf.bought")}>
            <Text type="inherit" hasTabularNumbers>
              {grams(t, traded.boughtGrams)} · {formatLedgerPKR(traded.boughtPkr)}
            </Text>
          </MetadataListItem>
          <MetadataListItem label={t("pf.sold")}>
            <Text type="inherit" hasTabularNumbers>
              {grams(t, traded.soldGrams)} · {formatLedgerPKR(traded.soldPkr)}
            </Text>
          </MetadataListItem>
          <MetadataListItem label={t("pfa.charges")}>
            <Text type="inherit" hasTabularNumbers>
              {formatLedgerPKR(traded.chargesPkr)}
            </Text>
          </MetadataListItem>
        </MetadataList>
      </VStack>

      {traded.purities.map((purity) => {
        const held = now.holdings.find((h) => h.purity === purity.purity);
        const today = sellingRateFor(board, purity.purity);
        return (
          <VStack key={purity.purity} gap={3}>
            <Heading level={3}>{purity.purity}</Heading>
            <MetadataList columns="single" label={{ position: "start", width: "38%" }}>
              <MetadataListItem label={t("pf.bought")}>
                <Text type="inherit" hasTabularNumbers>
                  {grams(t, purity.boughtGrams)}
                </Text>
              </MetadataListItem>
              <MetadataListItem label={t("pf.sold")}>
                <Text type="inherit" hasTabularNumbers>
                  {grams(t, purity.soldGrams)}
                </Text>
              </MetadataListItem>
              <MetadataListItem label={t("pfa.held")}>
                <Text type="inherit" hasTabularNumbers>
                  {grams(t, held?.grams ?? 0)} · {((held?.grams ?? 0) / TOLA_IN_GRAMS).toFixed(3)}{" "}
                  {t.lang === "ur" ? "تولہ" : "tola"}
                </Text>
              </MetadataListItem>
              <MetadataListItem label={t("pfa.avgRate")}>
                <Text type="inherit" hasTabularNumbers>
                  {purity.averageRatePerTolaPkr === null
                    ? "—"
                    : t("pfa.perTola", { amount: formatLedgerPKR(purity.averageRatePerTolaPkr) })}
                </Text>
              </MetadataListItem>
              <MetadataListItem label={t("pfa.boardRate")}>
                <Text type="inherit" hasTabularNumbers>
                  {today ? t("pfa.perTola", { amount: formatLedgerPKR(today.perTola) }) : "—"}
                  {today && held?.estimated ? ` · ${t("pf.estimate")}` : ""}
                </Text>
              </MetadataListItem>
            </MetadataList>
          </VStack>
        );
      })}
    </VStack>
  );
}

/**
 * The two lines: what the gold was worth each published day, and what it had
 * cost by then. The space between them is the gain or the loss.
 */
function Chart({
  entries,
  board,
  history,
}: {
  entries: readonly PortfolioEntry[];
  board: RateSnapshot | undefined;
  history: readonly RateSnapshot[];
}) {
  const t = useT();

  const days = useMemo(() => withToday(history, board), [history, board]);
  const series = useMemo(() => valueSeries(entries, days), [entries, days]);
  const windows = seriesWindows(series.points.length);

  const [asked, setAsked] = useState<TrendWindow>(30);
  const window = windows.includes(asked) ? asked : 0;

  const points = useMemo(() => inWindow(series.points, window), [series.points, window]);
  const geometry = useMemo(() => seriesGeometry(points, BOX), [points]);

  /* The day under the finger, by index, or none. */
  const [here, setHere] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const first = days[0]?.date;
  const last = points.at(-1);

  if (!last) {
    return (
      <Text type="body" color="secondary">
        {t("pfa.none")}
      </Text>
    );
  }

  const shown = (here === null ? null : geometry?.dots[here]?.point) ?? last;
  const gap = pointGap(shown);

  const read = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!geometry || !rect || rect.width === 0) return;
    const x = ((clientX - rect.left) / rect.width) * BOX.w;
    const dot = nearestDot(geometry.dots, x);
    setHere(dot ? geometry.dots.indexOf(dot) : null);
  };

  const shortDay = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(dateLocale(t.lang), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

  const words = { lakh: t("pfa.lakh"), crore: t("pfa.crore") };

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {day(t, shown.date)}
          {shown.estimated ? ` · ${t("pf.estimate")}` : ""}
        </Text>
        <Text type="display-3" hasTabularNumbers>
          {formatLedgerPKR(shown.valuePkr)}
        </Text>
        <HStack gap={4} wrap="wrap">
          <Legend swatch="bg-gold-deep" label={t("pfa.value")} />
          <Legend
            swatch="bg-ink"
            label={`${t("pfa.cost")} ${formatLedgerPKR(shown.costPkr)}`}
            dashed
          />
        </HStack>
        <Text type="supporting" color="secondary">
          {t("pfa.gap")} <Signed amount={gap.pkr} pct={gap.pct} />
        </Text>
      </VStack>

      {windows.length > 1 ? (
        <SegmentedControl
          label={t("pfa.window")}
          value={String(window)}
          onChange={(value) => {
            setHere(null);
            setAsked(Number(value) as TrendWindow);
          }}
          layout="hug"
        >
          {windows.map((choice) => (
            <SegmentedControlItem
              key={choice}
              value={String(choice)}
              label={choice === 0 ? t("pfa.all") : t("pfa.days", { n: choice })}
            />
          ))}
        </SegmentedControl>
      ) : null}

      {geometry ? (
        /*
         * Left to right in Urdu as well, as the rate chart is: the x axis is
         * time, and turned around the chart would show a rise as a fall.
         */
        <div dir="ltr">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${BOX.w} ${BOX.h}`}
            className="h-auto w-full touch-pan-y select-none"
            role="img"
            aria-label={t("pfa.chartAlt", {
              from: day(t, points[0]!.date),
              to: day(t, last.date),
            })}
            onPointerMove={(e) => read(e.clientX)}
            onPointerDown={(e) => read(e.clientX)}
            onPointerLeave={() => setHere(null)}
          >
            {geometry.grid.map((rule) => (
              <g key={rule.value}>
                <line
                  x1={BOX.left}
                  y1={rule.y}
                  x2={BOX.right}
                  y2={rule.y}
                  className="text-warmgrey"
                  stroke="currentColor"
                  strokeOpacity="0.3"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />
                <text
                  x={BOX.axisX}
                  y={rule.y + 4}
                  textAnchor="end"
                  className="fill-warmgrey text-[13px]"
                >
                  {shortRupees(rule.value, words)}
                </text>
              </g>
            ))}

            <g className="text-gold-deep">
              <defs>
                <linearGradient id={FILL_ID} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d={geometry.area} fill={`url(#${FILL_ID})`} stroke="none" />
              <path
                d={geometry.value}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            <path
              d={geometry.cost}
              fill="none"
              className="text-ink"
              stroke="currentColor"
              strokeOpacity="0.7"
              strokeWidth="1.75"
              strokeDasharray="5 4"
            />

            {here !== null && geometry.dots[here] ? (
              <g>
                <line
                  x1={geometry.dots[here].x}
                  y1={BOX.top - 6}
                  x2={geometry.dots[here].x}
                  y2={BOX.bottom}
                  className="text-warmgrey"
                  stroke="currentColor"
                  strokeWidth="1"
                />
                <circle
                  cx={geometry.dots[here].x}
                  cy={geometry.dots[here].cost}
                  r="4"
                  className="fill-ink"
                />
                <circle
                  cx={geometry.dots[here].x}
                  cy={geometry.dots[here].value}
                  r="5"
                  className="fill-gold-deep"
                />
              </g>
            ) : null}

            {geometry.days.map((tick) => (
              <text
                key={tick.date}
                x={tick.x}
                y={BOX.dayY}
                textAnchor={
                  tick.x <= BOX.left + 1 ? "start" : tick.x >= BOX.right - 1 ? "end" : "middle"
                }
                className="fill-warmgrey text-[13px]"
              >
                {shortDay(tick.date)}
              </text>
            ))}
          </svg>
        </div>
      ) : (
        <Text type="supporting" color="secondary">
          {t("pfa.thin")}
        </Text>
      )}

      <VStack gap={1}>
        {first ? (
          <Text type="supporting" color="secondary">
            {t("pfa.since", { date: day(t, first) })}
          </Text>
        ) : null}
        {points.some((point) => point.estimated) ? (
          <Text type="supporting" color="secondary">
            {t("pfa.estimated")}
          </Text>
        ) : null}
        {series.unpriced.length > 0 ? (
          <Text type="supporting" color="secondary">
            {t("pfa.missing", { list: series.unpriced.join(", ") })}
          </Text>
        ) : null}
      </VStack>
    </VStack>
  );
}

function Legend({ swatch, label, dashed }: { swatch: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink">
      <span
        aria-hidden
        className={`inline-block h-0.5 w-4 ${swatch} ${dashed ? "opacity-70" : ""}`}
      />
      <span className="nums">{label}</span>
    </span>
  );
}
