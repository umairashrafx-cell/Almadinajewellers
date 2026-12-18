import { describe, expect, test } from "vitest";

import { summarise as librarySummarise, type PortfolioEntry } from "@/lib/portfolio";
import { sellingRateFor as librarySellingRateFor, type RateSnapshot } from "@/lib/rates";

import { personalNotification } from "./index.ts";
import {
  gainCrossing,
  goldPosition,
  percent,
  sellingRateFor,
  snapshotFrom,
  summarise,
  summariseGain,
  summariseWeekly,
} from "./portfolio.ts";

/**
 * The real board of 2026-11-02, the one src/lib/portfolio.test.ts uses, and
 * the boards that make the valuation take its other paths.
 */
const BOARD: RateSnapshot = {
  date: "2026-11-02",
  publishedAt: "2026-11-02T09:30:00+05:00",
  rates: [
    { karat: "24K", perTola: 414500, perGram: 35537 },
    { karat: "23.65K", perTola: 408500, perGram: 35023 },
    { karat: "22K", perTola: 374500, perGram: 32108 },
    { karat: "20K", perTola: 340400, perGram: 29184 },
  ],
};
const NO_PATHOR: RateSnapshot = {
  date: "2026-11-02",
  rates: [
    { karat: "24K", perTola: 414500, perGram: 35537 },
    { karat: "22K", perTola: 374500, perGram: 32108 },
  ],
};
const THIN: RateSnapshot = {
  date: "2026-11-02",
  rates: [{ karat: "22K", perTola: 374500, perGram: 32108 }],
};
const FALLBACK: RateSnapshot = { date: "", rates: BOARD.rates };
const BOARDS = [BOARD, NO_PATHOR, THIN, FALLBACK, undefined];

/** A small, repeatable random source, so a failure can be run again. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const PURITIES = ["24K", "23.65K", "22K", "21K", "20K", "18K", "19.5K", "22k", "999", "25K"];

/** A book as PostgREST hands one over: numbers, strings, and the odd blank. */
function book(seed: number): PortfolioEntry[] {
  const next = random(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]!;
  const count = 1 + Math.floor(next() * 12);

  return Array.from({ length: count }, (_, i) => {
    const purity = pick(PURITIES);
    const weight = Math.round(next() * 50_000) / 1000;
    const paid = Math.round(next() * 2_000_000);
    const making = next() < 0.5 ? 0 : Math.round(next() * 200_000);
    const other = next() < 0.7 ? 0 : Math.round(next() * 5_000);
    const asText = next() < 0.3;
    const blank = next() < 0.03;

    return {
      id: `e${seed}-${i}`,
      kind: next() < 0.65 ? "purchase" : "sale",
      happened_on: `2026-0${1 + Math.floor(next() * 9)}-1${Math.floor(next() * 9)}`,
      weight_g: asText ? String(weight) : weight,
      purity,
      karat: Number.parseFloat(purity) || 0,
      rate_per_tola_pkr: 374500,
      amount_paid_pkr: blank ? "" : asText ? String(paid) : paid,
      making_charges_pkr: making,
      other_charges_pkr: other,
      total_cost_pkr: paid + making + other,
      is_adjustment: next() < 0.1,
      counterparty: null,
      notes: null,
      created_at: `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`,
    };
  });
}

describe("the notifier's copy of the portfolio arithmetic", () => {
  test("prices every purity exactly as the library does, on every kind of board", () => {
    for (const board of BOARDS) {
      for (const purity of PURITIES) {
        expect(sellingRateFor(board, purity)).toEqual(librarySellingRateFor(board, purity));
      }
    }
  });

  test("summarises four hundred books exactly as the library does", () => {
    for (let seed = 1; seed <= 80; seed += 1) {
      const entries = book(seed);
      for (const board of BOARDS) {
        expect(summarise(entries, board)).toEqual(librarySummarise(entries, board));
      }
    }
  });
});

describe("reading the boards the trigger posts", () => {
  const today = [
    { karat: "22K", per_tola_pkr: 374500, per_gram_pkr: 32108 },
    { karat: "23.65K", per_tola_pkr: 408500, per_gram_pkr: 35023 },
    { karat: "24K", per_tola_pkr: 414500, per_gram_pkr: 35537 },
  ];

  test("is today's board when nothing is laid over it", () => {
    expect(snapshotFrom("2026-11-02", today)?.rates).toHaveLength(3);
  });

  test("puts back only the rows a correction changed", () => {
    const before = snapshotFrom("2026-11-02", today, [
      { karat: "22K", per_tola_pkr: 370000, per_gram_pkr: 31722 },
    ]);
    expect(before?.rates.find((r) => r.karat === "22K")?.perTola).toBe(370000);
    expect(before?.rates.find((r) => r.karat === "24K")?.perTola).toBe(414500);
  });

  test("is nothing without a date or a usable row", () => {
    expect(snapshotFrom(undefined, today)).toBeNull();
    expect(snapshotFrom("2026-11-02", [])).toBeNull();
    expect(snapshotFrom("2026-11-02", [{ karat: "22K", per_tola_pkr: 0 }])).toBeNull();
  });
});

describe("crossing a mark", () => {
  test("rising onto it reaches it, the new figure counting", () => {
    expect(gainCrossing(9.4, 10, 10)).toBe("up");
    expect(gainCrossing(-2, 0.3, 0)).toBe("up");
  });

  test("falling off it leaves it", () => {
    expect(gainCrossing(10, 9.4, 10)).toBe("down");
    expect(gainCrossing(0.3, -0.1, 0)).toBe("down");
  });

  test("staying on one side is not news, however long", () => {
    expect(gainCrossing(12, 13, 10)).toBeNull();
    expect(gainCrossing(8, 9.9, 10)).toBeNull();
    expect(gainCrossing(10, 10, 10)).toBeNull();
  });

  test("an unknown figure crosses nothing", () => {
    expect(gainCrossing(null, 12, 10)).toBeNull();
    expect(gainCrossing(9, null, 10)).toBeNull();
  });
});

describe("where a customer's gold stands", () => {
  // 10 g of 22K for Rs. 300,000 all in: at 32,108 a gram that is 321,080.
  const entries: PortfolioEntry[] = [
    {
      id: "a",
      kind: "purchase",
      happened_on: "2026-01-10",
      weight_g: 10,
      purity: "22K",
      karat: 22,
      rate_per_tola_pkr: 350000,
      amount_paid_pkr: 300000,
      making_charges_pkr: 0,
      other_charges_pkr: 0,
      total_cost_pkr: 300000,
      is_adjustment: false,
      counterparty: null,
      notes: null,
      created_at: "2026-01-10T00:00:00Z",
    },
  ];
  const lower: RateSnapshot = {
    date: "2026-11-02",
    rates: [{ karat: "22K", perTola: 349900, perGram: 30000 }],
  };

  test("is the gain over cost now, before this save, and over the week", () => {
    const position = goldPosition(entries, { now: BOARD, before: lower, weekAgo: lower });
    expect(position?.now).toBeCloseTo(7.0267, 3);
    expect(position?.before).toBe(0);
    expect(position?.week).toBeCloseTo(7.0267, 3);
  });

  test("says nothing about gold that is all sold, or that the board cannot price", () => {
    const sold: PortfolioEntry = {
      ...entries[0]!,
      id: "b",
      kind: "sale",
      amount_paid_pkr: 320000,
      total_cost_pkr: 320000,
      created_at: "2026-01-10T00:00:01Z",
    };
    expect(
      goldPosition([...entries, sold], { now: BOARD, before: null, weekAgo: null }),
    ).toBeNull();

    const silver = [{ ...entries[0]!, purity: "999", karat: null }];
    expect(goldPosition(silver, { now: BOARD, before: null, weekAgo: null })).toBeNull();
  });
});

describe("what the customer reads", () => {
  const position = { now: 10.04, before: 9.6, week: 1.23 };

  test("percentages are signed, one decimal, with a true minus and no −0.0%", () => {
    expect(percent(1.23)).toBe("+1.2%");
    expect(percent(-0.84)).toBe("−0.8%");
    expect(percent(-0.04)).toBe("0.0%");
  });

  test("never a rupee", () => {
    for (const lang of ["en", "ur"] as const) {
      const weekly = summariseWeekly(position, lang);
      const gain = summariseGain(10, "up", position, lang);
      for (const text of [weekly.title, weekly.body, gain.title, gain.body]) {
        expect(text).not.toMatch(/Rs|روپ/);
      }
    }
  });

  test("the weekly summary", () => {
    expect(summariseWeekly(position, "en")).toEqual({
      title: "Your gold this week",
      body: "+1.2% this week  ·  +10.0% over cost",
    });
    expect(summariseWeekly(position, "ur").title).toBe("آپ کا سونا، اس ہفتے");
  });

  test("the gain alert, both ways and at cost", () => {
    expect(summariseGain(10, "up", position, "en").title).toBe("Your gold is now 10% over cost");
    expect(summariseGain(10, "down", position, "en").title).toBe(
      "Your gold has fallen under 10% over cost",
    );
    expect(summariseGain(0, "up", position, "en").title).toBe("Your gold is back to what you paid");
    expect(summariseGain(0, "down", position, "en").title).toBe(
      "Your gold is now under what you paid",
    );
  });
});

describe("which notification a tied phone gets", () => {
  const en = "en" as const;

  test("a crossed mark, with the week left out on an ordinary day", () => {
    const said = personalNotification(
      { weekly: true, mark: 10, lang: en },
      { now: 10.2, before: 9.8, week: 1.5 },
      false,
    );
    expect(said?.tag).toBe("portfolio-gain");
    expect(said?.body).toBe("+10.2% over cost");
  });

  test("on the week's first board, one notification that says both", () => {
    const said = personalNotification(
      { weekly: true, mark: 10, lang: en },
      { now: 10.2, before: 9.8, week: 1.5 },
      true,
    );
    expect(said?.tag).toBe("portfolio-gain");
    expect(said?.body).toBe("+1.5% this week  ·  +10.2% over cost");
  });

  test("the weekly summary alone when no mark was crossed", () => {
    const said = personalNotification(
      { weekly: true, mark: 10, lang: en },
      { now: 12, before: 11, week: 1 },
      true,
    );
    expect(said?.tag).toBe("portfolio-weekly");
  });

  test("nothing when nothing was asked for or nothing happened", () => {
    expect(
      personalNotification(
        { weekly: false, mark: 10, lang: en },
        { now: 12, before: 11, week: 1 },
        true,
      ),
    ).toBeNull();
    expect(
      personalNotification(
        { weekly: true, mark: null, lang: en },
        { now: 12, before: 11, week: 1 },
        false,
      ),
    ).toBeNull();
  });
});
