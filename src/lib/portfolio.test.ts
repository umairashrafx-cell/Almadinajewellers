import { describe, expect, it } from "vitest";

import { holdings, type PortfolioEntry, summarise, valueHolding } from "./portfolio";
import type { RateSnapshot } from "./rates";

/**
 * The real board of 2026-11-02, read out of gold_rates rather than invented, so
 * the arithmetic here is the arithmetic a customer would actually have got.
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

/** A board with no pathor and no 24K, so nothing can be derived from it. */
const THIN_BOARD: RateSnapshot = {
  date: "2026-11-02",
  rates: [{ karat: "22K", perTola: 374500, perGram: 32108 }],
};

let tick = 0;

/**
 * One row, shaped as PostgREST would hand it over.
 *
 * total_cost_pkr is computed here exactly as the generated column computes it,
 * so a test cannot quietly disagree with the database about what a purchase
 * cost. created_at increments so that same-day entries keep their filing order.
 */
function entry(over: Partial<PortfolioEntry> = {}): PortfolioEntry {
  const base = {
    id: `e${++tick}`,
    kind: "purchase" as const,
    happened_on: "2026-01-10",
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
    created_at: `2026-01-10T00:00:${String(tick).padStart(2, "0")}Z`,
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

const only = (entries: PortfolioEntry[]) => {
  const list = holdings(entries);
  expect(list).toHaveLength(1);
  return list[0]!;
};

describe("what a purchase costs", () => {
  it("counts the money that actually left, charges included", () => {
    const held = only([entry({ amount_paid_pkr: 321000, making_charges_pkr: 25000 })]);

    expect(held.grams).toBe(10);
    expect(held.costBasisPkr).toBe(346000);
  });

  it("takes the customer's own figure rather than weight times rate", () => {
    // Haggled down to a round number: 320,000 against a computed 321,080.
    const held = only([entry({ amount_paid_pkr: 320000 })]);

    expect(held.costBasisPkr).toBe(320000);
  });
});

describe("valuing a holding", () => {
  it("prices a purity at its own rate, not at 24K scaled down", () => {
    const held = valueHolding(only([entry()]), BOARD);

    expect(held.marketValuePkr).toBe(321080);

    // The same ten grams run through the equivalent-24K figure instead. This is
    // the 1.46% the audit found: the ladder hangs off pathor, so 24K x 22/24
    // overstates 22K by 23.65/24. The pure-gold weight is a display figure and
    // this is why it is never a valuation input.
    expect(held.pureGrams).toBe(9.167);
    const wrong = Math.round(held.pureGrams * 35537);
    expect(wrong).toBe(325768);
    expect((wrong / held.marketValuePkr! - 1) * 100).toBeCloseTo(1.46, 2);
  });

  it("carries the rate's own date and publish moment", () => {
    const summary = summarise([entry()], BOARD);

    expect(summary.asOf).toBe("2026-11-02");
    expect(summary.publishedAt).toBe("2026-11-02T09:30:00+05:00");
  });

  it("marks a rate the shop never published as an estimate", () => {
    const summary = summarise([entry({ purity: "21K", karat: 21 }), entry()], BOARD);

    // 21K left the board in August; sellingRateFor works it out from pathor.
    expect(summary.estimated).toEqual(["21K"]);
    expect(summary.holdings.find((h) => h.purity === "21K")?.rate?.perTola).toBe(357400);
    expect(summary.holdings.find((h) => h.purity === "22K")?.estimated).toBe(false);
  });

  it("calls 20K an estimate even on a day the 20K buying row is published", () => {
    const summary = summarise([entry({ purity: "20K", karat: 20 })], BOARD);

    // BOARD carries a 20K row, but that is what the shop pays. The selling
    // rate a 20K holding is valued at is still worked out from pathor.
    expect(summary.estimated).toEqual(["20K"]);
    expect(summary.holdings[0]?.rate?.perTola).toBe(340400);
  });

  it("refuses to publish a total that is missing a holding", () => {
    const summary = summarise([entry(), entry({ purity: "18K", karat: 18 })], THIN_BOARD);

    // Nothing on this board can price 18K, so the total goes to null and says
    // which purity is missing, rather than quietly reporting only the 22K.
    expect(summary.unpriced).toEqual(["18K"]);
    expect(summary.marketValuePkr).toBeNull();
    expect(summary.unrealisedPkr).toBeNull();
    expect(summary.returnPct).toBeNull();
  });
});

describe("making charges are cost and never come back", () => {
  it("shows the whole making charge as a loss at the rate it was bought at", () => {
    // Bought at exactly today's rate, so the gold has not moved at all. The
    // only thing between cost and value is the 50,000 of making.
    const summary = summarise(
      [entry({ amount_paid_pkr: 321080, making_charges_pkr: 50000 })],
      BOARD,
    );

    expect(summary.costBasisPkr).toBe(371080);
    expect(summary.marketValuePkr).toBe(321080);
    expect(summary.unrealisedPkr).toBe(-50000);
  });
});

describe("the weighted average", () => {
  const twoBuys = [
    entry({ amount_paid_pkr: 321000 }),
    entry({ amount_paid_pkr: 350000, happened_on: "2026-02-10" }),
  ];

  it("pools several purchases of one purity", () => {
    const held = only(twoBuys);

    expect(held.grams).toBe(20);
    expect(held.costBasisPkr).toBe(671000);
    expect(held.averageCostPerTolaPkr).toBe(391320);
  });

  it("takes a partial sale's share of the basis away with it", () => {
    const held = only([
      ...twoBuys,
      entry({ kind: "sale", weight_g: 5, amount_paid_pkr: 160000, happened_on: "2026-03-10" }),
    ]);

    // A quarter of the holding leaves, so a quarter of the basis leaves:
    // 671,000 x 5/20 = 167,750 against 160,000 received.
    expect(held.grams).toBe(15);
    expect(held.costBasisPkr).toBe(503250);
    expect(held.realisedPkr).toBe(-7750);

    // And the basis left behind still belongs to the gold left behind, which is
    // the whole point: the average is untouched by a proportional sale.
    expect(held.averageCostPerTolaPkr).toBe(391320);
  });

  it("keeps each purity's costs to itself", () => {
    const summary = summarise(
      [entry(), entry({ purity: "24K", karat: 24, weight_g: 5, amount_paid_pkr: 177000 })],
      BOARD,
    );

    // Highest karat first.
    expect(summary.holdings.map((h) => h.purity)).toEqual(["24K", "22K"]);
    expect(summary.marketValuePkr).toBe(177685 + 321080);
    expect(summary.costBasisPkr).toBe(498000);
  });

  it("empties out exactly, without dividing by a holding of zero", () => {
    const held = only([
      entry({ amount_paid_pkr: 321000 }),
      entry({ kind: "sale", weight_g: 10, amount_paid_pkr: 300000, happened_on: "2026-03-10" }),
    ]);

    expect(held.grams).toBe(0);
    expect(held.costBasisPkr).toBe(0);
    expect(held.realisedPkr).toBe(-21000);
    expect(held.averageCostPerTolaPkr).toBeNull();
  });

  it("nets the cost of selling out of what was realised", () => {
    const held = only([
      entry({ amount_paid_pkr: 321000 }),
      entry({
        kind: "sale",
        weight_g: 10,
        amount_paid_pkr: 300000,
        other_charges_pkr: 5000,
        happened_on: "2026-03-10",
      }),
    ]);

    // The commission is money the customer did not receive, so it comes off the
    // proceeds rather than being added to the cost of gold they no longer hold.
    expect(held.realisedPkr).toBe(-26000);
  });
});

describe("realised and unrealised stay apart", () => {
  it("reports a closed sale and an open holding separately", () => {
    const summary = summarise(
      [
        entry({ amount_paid_pkr: 321000 }),
        entry({ kind: "sale", weight_g: 10, amount_paid_pkr: 340000, happened_on: "2026-03-10" }),
        entry({ purity: "24K", karat: 24, weight_g: 5, amount_paid_pkr: 177000 }),
      ],
      BOARD,
    );

    expect(summary.realisedPkr).toBe(19000);
    expect(summary.grams).toBe(5);
    expect(summary.marketValuePkr).toBe(177685);
    expect(summary.unrealisedPkr).toBe(685);
  });
});

describe("corrections", () => {
  it("counts inherited gold as held but not as bought", () => {
    const held = only([
      entry({ amount_paid_pkr: 0, is_adjustment: true, counterparty: "inherited" }),
    ]);

    expect(held.grams).toBe(10);
    expect(held.boughtGrams).toBe(0);
    // Inherited gold genuinely cost nothing, so every rupee of its value is
    // unrealised gain rather than a return on anything.
    expect(held.costBasisPkr).toBe(0);
  });
});

describe("a book that cannot be trusted says so", () => {
  it("turns a pool NaN rather than dropping an unreadable row", () => {
    const held = only([entry({ amount_paid_pkr: 321000 }), entry({ weight_g: "" })]);

    // The danger is the quiet version: 10 g and 321,000, which looks perfectly
    // reasonable and has lost a purchase.
    expect(Number.isNaN(held.grams)).toBe(true);
    expect(Number.isNaN(held.costBasisPkr)).toBe(true);
  });

  it("flags a sale larger than the holding instead of printing negative gold", () => {
    const summary = summarise(
      [
        entry({ weight_g: 5, amount_paid_pkr: 160000 }),
        entry({ kind: "sale", weight_g: 10, amount_paid_pkr: 340000, happened_on: "2026-03-10" }),
      ],
      BOARD,
    );

    // The holdings trigger refuses to store this, so reaching it means the book
    // was edited into an impossible state.
    expect(summary.inconsistent).toBe(true);
    expect(summary.grams).toBe(0);
  });

  it("reads a same-day purchase before the sale that empties it", () => {
    const summary = summarise(
      [
        entry({ amount_paid_pkr: 321000 }),
        entry({ kind: "sale", weight_g: 10, amount_paid_pkr: 330000 }),
      ],
      BOARD,
    );

    // Both on 2026-01-10. Ordered by date alone the sale could be processed
    // first and look like an oversell; created_at keeps the filing order.
    expect(summary.inconsistent).toBe(false);
    expect(summary.grams).toBe(0);
    expect(summary.realisedPkr).toBe(9000);
  });
});
