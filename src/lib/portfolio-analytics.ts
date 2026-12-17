/**
 * My Gold Portfolio over time: what the book was worth on each day the board
 * was published, what it had cost by then, and the trading totals.
 *
 * Pure arithmetic, like ./portfolio, which it leans on for every valuation:
 * each point on the chart is `summarise(the book as it stood that day, that
 * day's board)`. There is no second way of pricing gold in this file, so the
 * chart's last point is the dashboard's "value today" to the rupee, and a
 * change to the valuation rules moves both together.
 *
 * WHY ON THE PHONE AND NOT IN THE DATABASE. The plan proposed a
 * portfolio_value_series() function. It would have been a second copy of the
 * valuation -- the pathor ladder, the estimate flag, the refusal to total a
 * book with an unpriced purity -- in SQL, kept in step with this one by hand.
 * The inputs are small (a person's book, and three board rows a day since
 * 17 August 2026), gold_rates is public, and the book is already on the phone,
 * so the series is worked out here and nothing new runs on the server.
 *
 * THE RULES, from the plan's section 2.6:
 *   - One point per PUBLISHED day. A day with no board has no value and no
 *     point; nothing is interpolated.
 *   - Each point values the holdings as they stood on that day at that day's
 *     rates -- never today's holdings at old rates, which makes a purchase look
 *     as though it had always been there.
 *   - A day on which a held purity could not be priced is left out rather than
 *     totalled without it, and the purity is named.
 *   - A day valued with a worked-out rate is marked as an estimate.
 */

import { toMilligrams, toPaisa } from "./customers";
import { type PortfolioEntry, sortEntries, summarise } from "./portfolio";
import { niceStep, TREND_WINDOWS, type TrendBox, type TrendWindow } from "./rate-trend";
import { GOLD_KARATS, type RateSnapshot, TOLA_IN_GRAMS } from "./rates";

/**
 * The rows the series reads: the board's own gold rows. sellingRateFor works
 * every other purity out from these, so nothing else is needed -- and leaving
 * out the 20K buying row and the August 21K and 18K rows keeps them from being
 * mistaken for selling rates.
 */
export const SERIES_KARATS: readonly string[] = GOLD_KARATS;

/** One row of gold_rates, as the history query hands it over. */
export type BoardRow = {
  rate_date: string;
  karat: string;
  rate_per_gram_pkr: number | string;
  rate_per_tola_pkr: number | string;
};

/** The rows gathered into one board per day, oldest first. */
export function boardDays(rows: readonly BoardRow[]): RateSnapshot[] {
  const byDay = new Map<string, RateSnapshot>();

  for (const row of rows) {
    if (!row.rate_date) continue;
    let day = byDay.get(row.rate_date);
    if (!day) {
      day = { date: row.rate_date, rates: [] };
      byDay.set(row.rate_date, day);
    }
    day.rates.push({
      karat: row.karat,
      perGram: Number(row.rate_per_gram_pkr),
      perTola: Number(row.rate_per_tola_pkr),
    });
  }

  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The history, finished with the board the dashboard is showing.
 *
 * The dashboard's board takes the place of the same day's row -- the rate may
 * have been revised since the history was kept -- and is added when it is
 * newer, as it is when the history comes from the phone's store. Either way
 * the series ends on exactly the board the headline figure was priced at.
 */
export function withToday(
  history: readonly RateSnapshot[],
  board: RateSnapshot | undefined,
): RateSnapshot[] {
  if (!board?.date) return [...history];
  return [...history.filter((day) => day.date !== board.date), board].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

/** The book on one published day. */
export type ValuePoint = {
  date: string;
  /** What the gold held that day was worth at that day's board. */
  valuePkr: number;
  /** What the gold held that day had cost, making charges included. */
  costPkr: number;
  /** Valued, at least in part, at a rate worked out from pathor. */
  estimated: boolean;
};

export type ValueSeries = {
  /** Oldest first. */
  points: ValuePoint[];
  /** Purities that kept some days off the chart: held, and not priceable. */
  unpriced: string[];
};

/**
 * One point per published day, from the first day the book holds anything.
 *
 * A book that starts before the board does -- gold bought in 2025, say --
 * starts on the board's first day, because there is no published rate before
 * it to value anything at. The screen names that day.
 */
export function valueSeries(
  entries: readonly PortfolioEntry[],
  days: readonly RateSnapshot[],
): ValueSeries {
  const book = sortEntries(entries);
  const first = book[0]?.happened_on;
  if (!first) return { points: [], unpriced: [] };

  const points: ValuePoint[] = [];
  const unpriced = new Set<string>();
  let upTo = 0;

  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.date < first) continue;

    /* The book as it stood at the end of that day: everything dated on or
     * before it. Entries are oldest first, so this only ever moves forward. */
    while (upTo < book.length && book[upTo]!.happened_on <= day.date) upTo += 1;

    const summary = summarise(book.slice(0, upTo), day);
    if (summary.marketValuePkr === null) {
      for (const purity of summary.unpriced) unpriced.add(purity);
      continue;
    }

    points.push({
      date: day.date,
      valuePkr: summary.marketValuePkr,
      costPkr: summary.costBasisPkr,
      estimated: summary.estimated.length > 0,
    });
  }

  return { points, unpriced: [...unpriced].sort() };
}

/** Value less cost on one day, and as a share of the cost. Never "profit":
 *  the gold is unsold. */
export function pointGap(point: ValuePoint): { pkr: number; pct: number | null } {
  const pkr = point.valuePkr - point.costPkr;
  return { pkr, pct: point.costPkr > 0 ? (pkr / point.costPkr) * 100 : null };
}

/**
 * The windows worth offering for this many points, in published days.
 *
 * The rate chart's list, keeping only the windows that would show less than
 * everything; "all" is always last, so a young book still has its one choice.
 */
export function seriesWindows(count: number): TrendWindow[] {
  return TREND_WINDOWS.filter((window) => window === 0 || count > window);
}

/** The last `window` points, or all of them for 0. */
export function inWindow(points: readonly ValuePoint[], window: TrendWindow): ValuePoint[] {
  return window === 0 ? [...points] : points.slice(-window);
}

export type SeriesGeometry = {
  /** Market value, as a line: it moves every day the board does. */
  value: string;
  /** The same line closed to the floor, for the wash under it. */
  area: string;
  /**
   * Cost, as steps: it changes only on the days something was bought or sold,
   * and holds flat in between. Drawn as a slope it would claim the cost crept
   * up between two purchases, which it never does.
   */
  cost: string;
  /** Every day, placed. The finger reads the nearest of these. */
  dots: ReadonlyArray<{ x: number; value: number; cost: number; point: ValuePoint }>;
  /** Horizontal rules at round rupee figures. */
  grid: ReadonlyArray<{ y: number; value: number }>;
  /** The dates named along the foot: first, middle, last. */
  days: ReadonlyArray<{ x: number; date: string }>;
};

/**
 * Both lines on one scale, in the rate chart's box.
 *
 * One scale, because the space between the lines is the point of the chart:
 * it is the customer's gain or loss, and two scales would draw it wherever
 * they happened to put the lines.
 */
export function seriesGeometry(
  points: readonly ValuePoint[],
  box: TrendBox,
): SeriesGeometry | null {
  if (points.length < 2) return null;

  const figures = points.flatMap((point) => [point.valuePkr, point.costPkr]);
  const low = Math.min(...figures);
  const high = Math.max(...figures);
  /* Air above and below, and some when nothing moved, as the rate chart does. */
  const pad = Math.max((high - low) * 0.12, 1);
  const lo = low - pad;
  const hi = high + pad;
  const span = hi - lo;

  const { left, right, top, bottom } = box;
  const x = (index: number) => left + (index / (points.length - 1)) * (right - left);
  const y = (figure: number) => bottom - ((figure - lo) / span) * (bottom - top);
  const at = (n: number) => Number(n.toFixed(2));

  const dots = points.map((point, index) => ({
    x: at(x(index)),
    value: at(y(point.valuePkr)),
    cost: at(y(point.costPkr)),
    point,
  }));

  const value = dots.map((dot, i) => `${i === 0 ? "M" : "L"}${dot.x},${dot.value}`).join(" ");
  const cost = dots
    .map((dot, i) => (i === 0 ? `M${dot.x},${dot.cost}` : `H${dot.x} V${dot.cost}`))
    .join(" ");

  const step = niceStep(span);
  const grid: { y: number; value: number }[] = [];
  for (let figure = Math.ceil(lo / step) * step; figure <= hi; figure += step) {
    grid.push({ y: at(y(figure)), value: Math.round(figure) });
  }

  const named = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const days = [...new Set(named)].map((index) => ({
    x: at(x(index)),
    date: points[index]!.date,
  }));

  return {
    value,
    area: `${value} L${right},${bottom} L${left},${bottom} Z`,
    cost,
    dots,
    grid,
    days,
  };
}

/**
 * A rupee figure short enough for the chart's edge: 85,000, then lakh and
 * crore, the way the figures are said here. 9,50,000 is "9.5 lakh".
 */
export function shortRupees(figure: number, words: { lakh: string; crore: string }): string {
  const size = Math.abs(figure);
  const trim = (n: number) => String(Number(n.toFixed(2)));
  if (size >= 1e7) return `${trim(figure / 1e7)} ${words.crore}`;
  if (size >= 1e5) return `${trim(figure / 1e5)} ${words.lakh}`;
  return Math.round(figure).toLocaleString("en-US");
}

/** What was bought and sold of one purity, over the whole book. */
export type PurityTrades = {
  purity: string;
  karat: number;
  boughtGrams: number;
  /** For the gold alone: making and other charges are in chargesPkr. */
  boughtPkr: number;
  chargesPkr: number;
  soldGrams: number;
  /** What the sales brought in, before any charge on them. */
  soldPkr: number;
  /**
   * The gold rate paid on average, per tola: boughtPkr over the tolas bought.
   * Making is left out so it can be read against the board's rate.
   */
  averageRatePerTolaPkr: number | null;
};

export type Trades = {
  purities: PurityTrades[];
  boughtGrams: number;
  boughtPkr: number;
  chargesPkr: number;
  soldGrams: number;
  soldPkr: number;
};

/**
 * Every purchase and sale, added up, highest karat first.
 *
 * Adjustments are left out, as holdings() leaves them out of its trading
 * figures: a re-weighing is not a purchase. Kept in integer paisa and
 * milligrams for the reason ./portfolio gives, and an unreadable figure turns
 * its purity's totals into NaN rather than being dropped.
 */
export function trades(entries: readonly PortfolioEntry[]): Trades {
  type Sum = {
    purity: string;
    karat: number;
    boughtMg: number;
    boughtPaisa: number;
    chargesPaisa: number;
    soldMg: number;
    soldPaisa: number;
  };
  const byPurity = new Map<string, Sum>();

  for (const entry of entries) {
    if (entry.is_adjustment) continue;

    let sum = byPurity.get(entry.purity);
    if (!sum) {
      sum = {
        purity: entry.purity,
        karat: Number(entry.karat),
        boughtMg: 0,
        boughtPaisa: 0,
        chargesPaisa: 0,
        soldMg: 0,
        soldPaisa: 0,
      };
      byPurity.set(entry.purity, sum);
    }

    const mg = toMilligrams(entry.weight_g) ?? NaN;
    const paid = toPaisa(entry.amount_paid_pkr) ?? NaN;

    if (entry.kind === "sale") {
      sum.soldMg += mg;
      sum.soldPaisa += paid;
      continue;
    }

    sum.boughtMg += mg;
    sum.boughtPaisa += paid;
    sum.chargesPaisa +=
      (toPaisa(entry.making_charges_pkr) ?? NaN) + (toPaisa(entry.other_charges_pkr) ?? NaN);
  }

  const purities = [...byPurity.values()]
    .map((sum) => {
      const boughtGrams = sum.boughtMg / 1000;
      const boughtPkr = sum.boughtPaisa / 100;
      const tolas = boughtGrams / TOLA_IN_GRAMS;
      return {
        purity: sum.purity,
        karat: sum.karat,
        boughtGrams,
        boughtPkr,
        chargesPkr: sum.chargesPaisa / 100,
        soldGrams: sum.soldMg / 1000,
        soldPkr: sum.soldPaisa / 100,
        averageRatePerTolaPkr: tolas > 0 ? Math.round(boughtPkr / tolas) : null,
      };
    })
    .sort((a, b) => b.karat - a.karat || a.purity.localeCompare(b.purity));

  const total = (pick: (p: PurityTrades) => number) =>
    purities.reduce((sum, purity) => sum + pick(purity), 0);

  return {
    purities,
    boughtGrams: total((p) => p.boughtGrams),
    boughtPkr: total((p) => p.boughtPkr),
    chargesPkr: total((p) => p.chargesPkr),
    soldGrams: total((p) => p.soldGrams),
    soldPkr: total((p) => p.soldPkr),
  };
}
