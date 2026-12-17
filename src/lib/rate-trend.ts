import type { RatePoint } from "@/lib/rates";

/**
 * The shape of the shop's own rate over time.
 *
 * Arithmetic only: windows, the summary figures, and the geometry of the line.
 * It is here rather than in the component for the usual reason -- a chart that
 * plots the wrong number is a lie told confidently, and a lie can be caught in
 * a test when it is a function and not an SVG.
 *
 * Every figure comes from the published board. Nothing is interpolated and no
 * missing day is invented: a day the shop did not publish simply is not a
 * point, and the line joins the days that exist.
 */

/** The windows the chart offers, in published days. 0 is everything held. */
export const TREND_WINDOWS = [7, 30, 90, 0] as const;

export type TrendWindow = (typeof TREND_WINDOWS)[number];

/**
 * The last `window` published days, oldest first.
 *
 * Sorted here rather than trusted: the query hands these back newest first,
 * the loader may hand them on in either order, and a series plotted backwards
 * reads as a rise when the rate fell. Sorting by the date string is safe --
 * they are ISO days, where lexical order is chronological order.
 */
export function trendWindow(
  series: ReadonlyArray<RatePoint>,
  window: TrendWindow,
): ReadonlyArray<RatePoint> {
  const clean = series
    .filter((point) => point.date !== "" && Number.isFinite(Number(point.perTola)))
    .map((point) => ({ date: point.date, perTola: Number(point.perTola) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return window === 0 ? clean : clean.slice(-window);
}

/** What the window did, in the four figures worth saying out loud. */
export type TrendSummary = {
  first: RatePoint;
  last: RatePoint;
  low: RatePoint;
  high: RatePoint;
  /** Last minus first, in rupees per tola. */
  change: number;
  /** The same as a percentage of the first day. Zero when that day was zero. */
  pct: number;
  average: number;
};

/** Null under two days: one point is a dot, not a trend. */
export function summariseTrend(points: ReadonlyArray<RatePoint>): TrendSummary | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (points.length < 2 || !first || !last) return null;

  let low = first;
  let high = first;
  let total = 0;

  for (const point of points) {
    if (point.perTola < low.perTola) low = point;
    if (point.perTola > high.perTola) high = point;
    total += point.perTola;
  }

  const change = last.perTola - first.perTola;

  return {
    first,
    last,
    low,
    high,
    change,
    pct: first.perTola === 0 ? 0 : (change / first.perTola) * 100,
    average: total / points.length,
  };
}

/**
 * The box the chart is drawn in, in its own units.
 *
 * A fixed viewBox scaled by the browser, so the whole thing keeps its
 * proportions: the admin's sparkline stretches to its container and can do
 * that because it carries no text, and the moment a chart has figures along
 * its edge a stretched one has figures of different widths at either end.
 */
export type TrendBox = {
  w: number;
  h: number;
  /** The plotted area, leaving the right-hand strip for the rupee figures. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Where the rupee figures are set, right-aligned. */
  axisX: number;
  /** The baseline the dates sit on. */
  dayY: number;
};

export const TREND_BOX: TrendBox = {
  w: 720,
  h: 232,
  left: 10,
  right: 636,
  top: 16,
  bottom: 196,
  axisX: 714,
  dayY: 222,
};

/**
 * The same chart on a phone.
 *
 * Not the wide one scaled down: a 720-unit box drawn 340 pixels wide halves
 * every figure along its edge, and a chart whose axis cannot be read is a
 * decoration. The narrow box is nearly square, so the same text comes out
 * nearly full size, and the line has the height to show a move that a
 * letterbox would flatten.
 */
export const TREND_BOX_NARROW: TrendBox = {
  w: 380,
  h: 250,
  left: 6,
  right: 302,
  top: 14,
  bottom: 206,
  axisX: 376,
  dayY: 234,
};

export type TrendGeometry = {
  /** The line itself, as an SVG path. */
  line: string;
  /** The same line dropped to the floor and closed, for the wash under it. */
  area: string;
  /** Every day, placed -- the hover reads the nearest of these. */
  dots: ReadonlyArray<{ x: number; y: number; point: RatePoint }>;
  /** The horizontal rules, at round rupee figures. */
  grid: ReadonlyArray<{ y: number; value: number }>;
  /** The dates named along the foot: first, middle, last. */
  days: ReadonlyArray<{ x: number; date: string }>;
};

/**
 * A step that lands on a figure somebody would say: 500, 2,000, 25,000.
 *
 * Gridlines at the quarters of whatever the range happens to be would be
 * labelled 394,837 and 397,112, which is a chart that has measured itself
 * rather than the rate.
 */
export function niceStep(span: number, target = 4): number {
  if (!(span > 0)) return 1;
  const raw = span / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  for (const multiple of [1, 2, 2.5, 5]) {
    if (raw <= magnitude * multiple) return magnitude * multiple;
  }
  return magnitude * 10;
}

/** Null under two days, for the reason summariseTrend gives. */
export function trendGeometry(
  points: ReadonlyArray<RatePoint>,
  box: TrendBox = TREND_BOX,
): TrendGeometry | null {
  if (points.length < 2) return null;

  const values = points.map((point) => point.perTola);
  const low = Math.min(...values);
  const high = Math.max(...values);
  /*
   * A little air above and below, so the highest day is not drawn touching
   * the top edge -- and a hand's width of it when the rate never moved, where
   * the span is zero and the line would otherwise have nowhere to sit.
   */
  const pad = Math.max((high - low) * 0.12, 1);
  const lo = low - pad;
  const hi = high + pad;
  const span = hi - lo;

  const { left, right, top, bottom } = box;
  const x = (index: number) => left + (index / (points.length - 1)) * (right - left);
  const y = (value: number) => bottom - ((value - lo) / span) * (bottom - top);

  const dots = points.map((point, index) => ({
    x: Number(x(index).toFixed(2)),
    y: Number(y(point.perTola).toFixed(2)),
    point,
  }));

  const line = dots.map((dot, i) => `${i === 0 ? "M" : "L"}${dot.x},${dot.y}`).join(" ");

  const step = niceStep(span);
  const grid: { y: number; value: number }[] = [];
  for (let value = Math.ceil(lo / step) * step; value <= hi; value += step) {
    grid.push({ y: Number(y(value).toFixed(2)), value: Math.round(value) });
  }

  /* First, middle and last. On two days the middle is one of them, so the
     dates are deduplicated rather than drawn over each other. */
  const named = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const days = [...new Set(named)].map((index) => ({
    x: Number(x(index).toFixed(2)),
    date: points[index]!.date,
  }));

  return { line, area: `${line} L${right},${bottom} L${left},${bottom} Z`, dots, grid, days };
}

/**
 * The day nearest a point on the chart, by its x alone.
 *
 * A finger is not accurate enough to ask it for the nearest point in two
 * dimensions: somebody dragging along a line that is climbing steeply would
 * lose the day under their thumb every time the line left their row.
 */
export function nearestDot<T extends { x: number }>(
  dots: ReadonlyArray<T>,
  x: number,
): T | undefined {
  let best: T | undefined;
  let bestGap = Infinity;

  for (const dot of dots) {
    const gap = Math.abs(dot.x - x);
    if (gap < bestGap) {
      bestGap = gap;
      best = dot;
    }
  }

  return best;
}
