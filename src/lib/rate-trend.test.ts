import { describe, expect, it } from "vitest";

import type { RatePoint } from "./rates";
import { TREND_BOX, nearestDot, summariseTrend, trendGeometry, trendWindow } from "./rate-trend";

/**
 * The rate chart on the public page.
 *
 * What these protect: the chart is the one place on the site where a figure
 * is drawn rather than printed, and a line plotted backwards or scaled wrong
 * says the rate did the opposite of what it did -- to a reader who cannot
 * check it against anything, because the shape IS the claim.
 */

// Invented figures. No real board day belongs in a test.
function day(date: string, perTola: number): RatePoint {
  return { date, perTola };
}

const WEEK: RatePoint[] = [
  day("2026-12-01", 400000),
  day("2026-12-02", 402000),
  day("2026-12-03", 398000),
  day("2026-12-04", 405000),
];

describe("trendWindow", () => {
  it("puts the oldest day first, whichever way the query handed them over", () => {
    const newestFirst = [...WEEK].reverse();
    expect(trendWindow(newestFirst, 0).map((p) => p.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
  });

  it("keeps the newest days when the window is shorter than the book", () => {
    expect(trendWindow(WEEK, 7).length).toBe(4);
    const two = trendWindow(WEEK, 30).slice(-2);
    expect(two.map((p) => p.date)).toEqual(["2026-12-03", "2026-12-04"]);
  });

  it("drops a day the board has no readable figure for", () => {
    const broken = [...WEEK, day("2026-12-05", Number.NaN)];
    expect(trendWindow(broken, 0).map((p) => p.date)).not.toContain("2026-12-05");
  });
});

describe("summariseTrend", () => {
  it("measures the change from the first day of the window to the last", () => {
    const summary = summariseTrend(WEEK);
    expect(summary?.change).toBe(5000);
    expect(summary?.pct).toBeCloseTo(1.25, 4);
    expect(summary?.low.date).toBe("2026-12-03");
    expect(summary?.high.date).toBe("2026-12-04");
    expect(summary?.average).toBe(401250);
  });

  it("says nothing at all on one day, which is a dot and not a trend", () => {
    expect(summariseTrend(WEEK.slice(0, 1))).toBeNull();
    expect(summariseTrend([])).toBeNull();
  });
});

describe("trendGeometry", () => {
  it("draws the highest day above the lowest, inside the box", () => {
    const geometry = trendGeometry(WEEK)!;
    const high = geometry.dots.find((d) => d.point.date === "2026-12-04")!;
    const low = geometry.dots.find((d) => d.point.date === "2026-12-03")!;

    // SVG y grows downwards, so the dear day is the smaller number.
    expect(high.y).toBeLessThan(low.y);
    for (const dot of geometry.dots) {
      expect(dot.y).toBeGreaterThanOrEqual(TREND_BOX.top);
      expect(dot.y).toBeLessThanOrEqual(TREND_BOX.bottom);
      expect(dot.x).toBeGreaterThanOrEqual(TREND_BOX.left);
      expect(dot.x).toBeLessThanOrEqual(TREND_BOX.right);
    }
  });

  it("spans the full width, oldest on the left", () => {
    const geometry = trendGeometry(WEEK)!;
    expect(geometry.dots[0]!.x).toBe(TREND_BOX.left);
    expect(geometry.dots.at(-1)!.x).toBe(TREND_BOX.right);
    expect(geometry.dots[0]!.point.date).toBe("2026-12-01");
  });

  it("names the gridlines at figures somebody would say", () => {
    const geometry = trendGeometry(WEEK)!;
    expect(geometry.grid.length).toBeGreaterThan(1);
    /* Every line lands on a round step, not on whatever the range divided
       into -- and no line is drawn outside the plot. */
    const step = geometry.grid[1]!.value - geometry.grid[0]!.value;
    for (const line of geometry.grid) {
      expect(line.value % step).toBe(0);
      expect(line.y).toBeGreaterThanOrEqual(TREND_BOX.top - 0.01);
      expect(line.y).toBeLessThanOrEqual(TREND_BOX.bottom + 0.01);
    }
  });

  it("draws a week that never moved as a line across the middle", () => {
    const flat = ["2026-12-01", "2026-12-02", "2026-12-03"].map((d) => day(d, 400000));
    const geometry = trendGeometry(flat)!;
    const middle = (TREND_BOX.top + TREND_BOX.bottom) / 2;
    for (const dot of geometry.dots) expect(dot.y).toBeCloseTo(middle, 1);
  });

  it("closes the wash under the line on the floor of the plot", () => {
    const geometry = trendGeometry(WEEK)!;
    expect(geometry.area.endsWith(`L${TREND_BOX.left},${TREND_BOX.bottom} Z`)).toBe(true);
  });

  it("names three days, and two when that is all there are", () => {
    expect(trendGeometry(WEEK)!.days.length).toBe(3);
    expect(trendGeometry(WEEK.slice(0, 2))!.days.length).toBe(2);
  });

  it("draws nothing from one day", () => {
    expect(trendGeometry(WEEK.slice(0, 1))).toBeNull();
  });
});

describe("nearestDot", () => {
  it("answers by x alone, so a steep line does not lose the thumb", () => {
    const dots = trendGeometry(WEEK)!.dots;
    expect(nearestDot(dots, TREND_BOX.left - 50)?.point.date).toBe("2026-12-01");
    expect(nearestDot(dots, TREND_BOX.right + 50)?.point.date).toBe("2026-12-04");
    expect(nearestDot([], 10)).toBeUndefined();
  });
});
