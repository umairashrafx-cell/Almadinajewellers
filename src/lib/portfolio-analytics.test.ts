import { describe, expect, it } from "vitest";

import { type PortfolioEntry, summarise } from "./portfolio";
import {
  boardDays,
  inWindow,
  pointGap,
  seriesGeometry,
  seriesWindows,
  shortRupees,
  trades,
  valueSeries,
  type ValuePoint,
  withToday,
} from "./portfolio-analytics";
import { TREND_BOX_NARROW } from "./rate-trend";
import type { RateSnapshot } from "./rates";

/** A board for one day, with pathor and 22K moving together. */
function board(date: string, pathor: number, jewellery: number, piece?: number): RateSnapshot {
  const rate = (karat: string, perTola: number) => ({
    karat,
    perTola,
    perGram: Math.round(perTola / 11.6638),
  });
  return {
    date,
    rates: [...(piece ? [rate("24K", piece)] : []), rate("23.65K", pathor), rate("22K", jewellery)],
  };
}

let tick = 0;

function entry(over: Partial<PortfolioEntry> = {}): PortfolioEntry {
  const base = {
    id: `e${++tick}`,
    kind: "purchase" as const,
    happened_on: "2026-11-02",
    weight_g: 10,
    purity: "22K",
    karat: 22,
    rate_per_tola_pkr: 374500,
    amount_paid_pkr: 321000,
    making_charges_pkr: 0,
    other_charges_pkr: 0,
    is_adjustment: false,
    counterparty: null,
    notes: null,
    created_at: `2026-11-02T00:00:${String(tick).padStart(2, "0")}Z`,
    ...over,
  };
  return {
    ...base,
    total_cost_pkr:
      Number(base.amount_paid_pkr) +
      Number(base.making_charges_pkr) +
      Number(base.other_charges_pkr),
  };
}

const DAYS = [
  board("2026-11-01", 400000, 366700),
  board("2026-11-02", 408500, 374500),
  board("2026-11-04", 410000, 375800),
  board("2026-11-05", 405000, 371300),
];

describe("boardDays", () => {
  it("gathers rows into one board a day, oldest first, as numbers", () => {
    const days = boardDays([
      {
        rate_date: "2026-11-02",
        karat: "22K",
        rate_per_gram_pkr: "32108",
        rate_per_tola_pkr: 374500,
      },
      {
        rate_date: "2026-11-01",
        karat: "22K",
        rate_per_gram_pkr: 31440,
        rate_per_tola_pkr: 366700,
      },
      {
        rate_date: "2026-11-02",
        karat: "23.65K",
        rate_per_gram_pkr: 35023,
        rate_per_tola_pkr: 408500,
      },
    ]);

    expect(days.map((d) => d.date)).toEqual(["2026-11-01", "2026-11-02"]);
    expect(days[1]?.rates).toEqual([
      { karat: "22K", perGram: 32108, perTola: 374500 },
      { karat: "23.65K", perGram: 35023, perTola: 408500 },
    ]);
  });
});

describe("withToday", () => {
  it("puts the dashboard's board in place of the same day's row", () => {
    const revised = board("2026-11-05", 406000, 372200);
    const days = withToday(DAYS, revised);

    expect(days).toHaveLength(4);
    expect(days.at(-1)).toBe(revised);
  });

  it("adds the dashboard's board when the kept history is older", () => {
    const today = board("2026-11-06", 407000, 373100);
    expect(
      withToday(DAYS, today)
        .map((d) => d.date)
        .at(-1),
    ).toBe("2026-11-06");
  });

  it("leaves the history alone with no board", () => {
    expect(withToday(DAYS, undefined)).toEqual(DAYS);
  });
});

describe("valueSeries", () => {
  it("values the book as it stood each day, at that day's board", () => {
    const series = valueSeries(
      [
        entry({ happened_on: "2026-11-02" }),
        entry({
          happened_on: "2026-11-04",
          created_at: "2026-11-04T00:00:00Z",
          weight_g: 5,
          amount_paid_pkr: 161000,
        }),
      ],
      DAYS,
    );

    // 1 November is before the first entry: nothing held, no point.
    expect(series.points.map((p) => p.date)).toEqual(["2026-11-02", "2026-11-04", "2026-11-05"]);

    // On the 2nd only the first ten grams were held. Each point is exactly what
    // the dashboard would have said that day.
    const second = summarise([entry({ happened_on: "2026-11-02" })], DAYS[1]);
    expect(series.points[0]?.valuePkr).toBe(second.marketValuePkr);
    expect(series.points[0]?.costPkr).toBe(321000);

    // The 5 g bought on the 4th counts from the 4th, not before.
    expect(series.points[1]?.costPkr).toBe(482000);
    expect(series.points[2]?.costPkr).toBe(482000);
    expect(series.points[2]!.valuePkr).toBeLessThan(series.points[1]!.valuePkr);
  });

  it("starts a book older than the board on the board's first day", () => {
    const series = valueSeries([entry({ happened_on: "2025-06-01" })], DAYS);
    expect(series.points[0]?.date).toBe("2026-11-01");
  });

  it("keeps a day after everything is sold, at nothing", () => {
    const series = valueSeries(
      [
        entry({ happened_on: "2026-11-02" }),
        entry({
          kind: "sale",
          happened_on: "2026-11-04",
          created_at: "2026-11-04T00:00:00Z",
          amount_paid_pkr: 330000,
        }),
      ],
      DAYS,
    );

    expect(series.points.at(-1)).toMatchObject({ valuePkr: 0, costPkr: 0 });
  });

  it("leaves out a day it cannot price, and names the purity", () => {
    const thin: RateSnapshot = {
      date: "2026-11-03",
      rates: [{ karat: "22K", perTola: 374500, perGram: 32108 }],
    };
    const series = valueSeries(
      [entry({ purity: "21K", karat: 21, happened_on: "2026-11-02" })],
      [...DAYS, thin],
    );

    // Nothing on the 3rd's board can price 21K: no pathor, no 24K.
    expect(series.points.map((p) => p.date)).not.toContain("2026-11-03");
    expect(series.unpriced).toEqual(["21K"]);
    // And every 21K day it could price is an estimate.
    expect(series.points.every((p) => p.estimated)).toBe(true);
  });

  it("is empty for an empty book", () => {
    expect(valueSeries([], DAYS)).toEqual({ points: [], unpriced: [] });
  });
});

describe("pointGap", () => {
  it("is value less cost, and its share of the cost", () => {
    const gap = pointGap({ date: "d", valuePkr: 110000, costPkr: 100000, estimated: false });
    expect(gap.pkr).toBe(10000);
    expect(gap.pct).toBeCloseTo(10, 6);
  });

  it("has no percentage when nothing was paid", () => {
    expect(pointGap({ date: "d", valuePkr: 0, costPkr: 0, estimated: false }).pct).toBeNull();
  });
});

describe("windows", () => {
  it("offers only windows shorter than the book, and always all of it", () => {
    expect(seriesWindows(5)).toEqual([0]);
    expect(seriesWindows(20)).toEqual([7, 0]);
    expect(seriesWindows(112)).toEqual([7, 30, 90, 0]);
  });

  it("keeps the last days of the window", () => {
    const points = DAYS.map((d, i) => ({
      date: d.date,
      valuePkr: i,
      costPkr: 0,
      estimated: false,
    }));
    expect(inWindow(points, 7)).toHaveLength(4);
    expect(inWindow(points, 0)).toHaveLength(4);
    expect(inWindow([...points, ...points, ...points], 7)[0]?.valuePkr).toBe(1);
  });
});

describe("seriesGeometry", () => {
  const points: ValuePoint[] = [
    { date: "2026-11-02", valuePkr: 320000, costPkr: 321000, estimated: false },
    { date: "2026-11-04", valuePkr: 490000, costPkr: 482000, estimated: false },
    { date: "2026-11-05", valuePkr: 480000, costPkr: 482000, estimated: false },
  ];

  it("needs two days to draw a line", () => {
    expect(seriesGeometry(points.slice(0, 1), TREND_BOX_NARROW)).toBeNull();
  });

  it("puts both lines on one scale, inside the box", () => {
    const geometry = seriesGeometry(points, TREND_BOX_NARROW)!;
    const box = TREND_BOX_NARROW;

    for (const dot of geometry.dots) {
      expect(dot.value).toBeGreaterThanOrEqual(box.top);
      expect(dot.value).toBeLessThanOrEqual(box.bottom);
      expect(dot.cost).toBeGreaterThanOrEqual(box.top);
      expect(dot.cost).toBeLessThanOrEqual(box.bottom);
    }
    // One scale: the same rupees sit at the same height on either line.
    expect(geometry.dots[1]!.cost).toBe(geometry.dots[2]!.cost);
    expect(geometry.dots[0]!.x).toBe(box.left);
    expect(geometry.dots[2]!.x).toBe(box.right);
  });

  it("draws the cost as steps and the value as a line", () => {
    const geometry = seriesGeometry(points, TREND_BOX_NARROW)!;
    expect(geometry.cost).toMatch(/^M[\d.]+,[\d.]+ H[\d.]+ V[\d.]+ H[\d.]+ V[\d.]+$/);
    expect(geometry.value).toMatch(/^M[\d.]+,[\d.]+ L[\d.]+,[\d.]+ L[\d.]+,[\d.]+$/);
  });

  it("rules the grid at round figures and names three days", () => {
    const geometry = seriesGeometry(points, TREND_BOX_NARROW)!;
    expect(geometry.grid.length).toBeGreaterThan(1);
    for (const rule of geometry.grid) expect(rule.value % 25000).toBe(0);
    expect(geometry.days.map((d) => d.date)).toEqual(["2026-11-02", "2026-11-04", "2026-11-05"]);
  });
});

describe("shortRupees", () => {
  const words = { lakh: "lakh", crore: "cr" };

  it("says lakh and crore the way they are said here", () => {
    expect(shortRupees(85000, words)).toBe("85,000");
    expect(shortRupees(950000, words)).toBe("9.5 lakh");
    expect(shortRupees(1250000, words)).toBe("12.5 lakh");
    expect(shortRupees(12500000, words)).toBe("1.25 cr");
    expect(shortRupees(400000, words)).toBe("4 lakh");
  });
});

describe("trades", () => {
  it("adds up purchases and sales per purity, leaving adjustments out", () => {
    const result = trades([
      entry({ weight_g: 11.664, amount_paid_pkr: 358500, making_charges_pkr: 12000 }),
      entry({ weight_g: 23.328, amount_paid_pkr: 480000, other_charges_pkr: 500 }),
      entry({ kind: "sale", weight_g: 15, amount_paid_pkr: 385800, other_charges_pkr: 1000 }),
      entry({ is_adjustment: true, weight_g: 0.1, amount_paid_pkr: 0 }),
      entry({ purity: "24K", karat: 24, weight_g: 10, amount_paid_pkr: 282925 }),
    ]);

    expect(result.purities.map((p) => p.purity)).toEqual(["24K", "22K"]);

    const jewellery = result.purities[1]!;
    expect(jewellery.boughtGrams).toBeCloseTo(34.992, 6);
    expect(jewellery.boughtPkr).toBe(838500);
    expect(jewellery.chargesPkr).toBe(12500);
    expect(jewellery.soldGrams).toBe(15);
    expect(jewellery.soldPkr).toBe(385800);
    // 838,500 for 3 tola of gold: the rate paid, without the making.
    expect(jewellery.averageRatePerTolaPkr).toBe(Math.round(838500 / (34.992 / 11.6638)));

    expect(result.boughtPkr).toBe(838500 + 282925);
    expect(result.chargesPkr).toBe(12500);
    expect(result.soldPkr).toBe(385800);
  });

  it("has no average rate for a purity only ever sold", () => {
    const result = trades([entry({ kind: "sale" })]);
    expect(result.purities[0]?.averageRatePerTolaPkr).toBeNull();
  });
});
