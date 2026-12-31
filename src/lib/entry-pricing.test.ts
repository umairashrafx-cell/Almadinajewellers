import { describe, expect, it } from "vitest";

import {
  boardRateFor,
  entryNote,
  priceEntry,
  workingLine,
  type Pricing,
  type PricingInput,
} from "@/lib/entry-pricing";
import { FALLBACK_SNAPSHOT, type RateSnapshot } from "@/lib/rates";

/**
 * Pricing a ledger entry off the board.
 *
 * The expected figures are worked out here by hand from the sheet's own
 * formulas, not read back from counter-calc: a test whose answer comes from the
 * code under test agrees with that code even when both are wrong.
 *
 * Invented board. These are not any day's real rates.
 */

const BOARD: RateSnapshot = {
  date: "2026-12-04",
  rates: [
    { karat: "24K", perGram: 34036, perTola: 397000 },
    { karat: "23.65K", perGram: 33522, perTola: 391000 },
    { karat: "22K", perGram: 30736, perTola: 358500 },
    { karat: "999", perGram: 400, perTola: 4666 },
  ],
};

function priced(input: PricingInput, board: RateSnapshot = BOARD) {
  const result = priceEntry(input, board);
  if (!result.ok) throw new Error(`expected a price, got ${result.reason}`);
  return result;
}

function reason(result: Pricing): string | null {
  return result.ok ? null : result.reason;
}

describe("priceEntry on a sale", () => {
  it("adds the polish to the weight and charges it at the selling rate for the purity", () => {
    // 10 g + 10/11.664 x 0.5 = 10.42867 g; / 11.664 x 358,500 = 320,531.38.
    const sale = priced({ kind: "sale", purity: "22K", weightG: 10, perTola: 0.5 });
    expect(sale.rateKarat).toBe("22K");
    expect(sale.ratePerTola).toBe(358500);
    expect(sale.derived).toBe(false);
    expect(sale.adjustG).toBeCloseTo(0.42867, 5);
    expect(sale.pricedG).toBeCloseTo(10.42867, 5);
    expect(sale.amount).toBe(320531);
    expect(sale.buyBack).toBeNull();
  });

  it("charges a whole tola of 22K with no polish at exactly the board's figure", () => {
    expect(priced({ kind: "sale", purity: "22K", weightG: 11.664, perTola: null }).amount).toBe(
      358500,
    );
  });

  it("works out 21K from pathor, as the website does, and says it was worked out", () => {
    // 391,000 x 21/24 = 342,125, to the nearest hundred 342,100.
    const sale = priced({ kind: "sale", purity: "21K", weightG: 5, perTola: null });
    expect(sale.ratePerTola).toBe(342100);
    expect(sale.derived).toBe(true);
    expect(sale.amount).toBe(146648);
    expect(workingLine(sale)).toContain("worked out");
  });

  it("needs a purity, because the purity is what picks the rate", () => {
    expect(reason(priceEntry({ kind: "sale", purity: "", weightG: 10, perTola: 0.5 }, BOARD))).toBe(
      "no-purity",
    );
  });
});

describe("priceEntry on a purchase", () => {
  it("takes the kaat, in rati per tola, off the weight and pays the 24K rate on the rest", () => {
    // 11.664 g / 96 x (96 - 12) = 10.206 g of pure; / 11.664 x 397,000 = 347,375.
    const buy = priced({ kind: "purchase", purity: "24K", weightG: 11.664, perTola: 12 });
    expect(buy.rateKarat).toBe("24K");
    expect(buy.ratePerTola).toBe(397000);
    expect(buy.perTola).toBe(12);
    expect(buy.adjustG).toBeCloseTo(1.458, 6);
    expect(buy.pricedG).toBeCloseTo(10.206, 6);
    expect(buy.amount).toBe(347375);
  });

  it("never pays the selling rate for the piece's purity", () => {
    /* The mistake this guards against: a 22K piece bought in at the 22K SELLING
       rate would be paid for as if the shop were selling it. The rate is the
       24K rate, and only on the weight left after kaat. */
    const buy = priced({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 20 });
    expect(buy.rateKarat).toBe("24K");
    expect(buy.ratePerTola).not.toBe(358500);
    // 397,000 x 76/96 = 314,291.67.
    expect(buy.amount).toBe(314292);
    expect(buy.amount).toBeLessThan(
      priced({ kind: "sale", purity: "22K", weightG: 11.664, perTola: null }).amount,
    );
  });

  it("gives no figure for gold below 24K until somebody types the kaat", () => {
    /* Blank kaat on 22K would pay the 24K rate for gold that is not there. */
    for (const purity of ["22K", "21K", "18K", "23.65K", ""]) {
      expect(
        reason(priceEntry({ kind: "purchase", purity, weightG: 11.664, perTola: null }, BOARD)),
      ).toBe("needs-kaat");
    }
  });

  it("buys 24K with no kaat at the 24K rate on the full weight", () => {
    expect(priced({ kind: "purchase", purity: "24K", weightG: 11.664, perTola: null }).amount).toBe(
      397000,
    );
  });

  it("flags a figure above the website's buy-back, the overpayment that costs the shop", () => {
    /* The website buys each purity at its own rate, before the kaat: 358,500 a
       tola for 22K. A 22K tola with only the kaat its purity implies (2/24 of
       96 = 8 rati) comes to 397,000 x 88/96 = 363,917, more than that. */
    const low = priced({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 8 });
    expect(low.buyBackKarat).toBe("22K");
    expect(low.buyBack).toBe(358500);
    expect(low.amount).toBe(363917);
    expect(low.overBuyBack).toBe(true);

    // 397,000 x 86/96 = 355,646: over the 20K rate, but under the 22K one.
    const fair = priced({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 10 });
    expect(fair.amount).toBe(355646);
    expect(fair.overBuyBack).toBe(false);
  });

  it("holds each purity to its own buy-back rate, not to 22K's", () => {
    /* 391,000 x 18/24 = 293,250, to the hundred 293,300. With 20 rati of kaat
       18K comes to 397,000 x 76/96 = 314,292: fair for 22K, too much for 18K. */
    const low = priced({ kind: "purchase", purity: "18K", weightG: 11.664, perTola: 20 });
    expect(low.buyBackKarat).toBe("18K");
    expect(low.buyBack).toBe(293300);
    expect(low.overBuyBack).toBe(true);
  });

  it("holds gold with no purity picked to 22K, the most jewellery is worth", () => {
    const low = priced({ kind: "purchase", purity: "", weightG: 11.664, perTola: 8 });
    expect(low.buyBackKarat).toBe("22K");
    expect(low.overBuyBack).toBe(true);
  });

  it("holds only jewellery to the buy-back, not a 24K piece", () => {
    /* A rate agreed over the board's, which would flag a piece of jewellery. */
    const piece = priced({
      kind: "purchase",
      purity: "24K",
      weightG: 11.664,
      perTola: null,
      ratePerTola: 398000,
    });
    expect(piece.amount).toBeGreaterThan(piece.buyBack ?? 0);
    expect(piece.overBuyBack).toBe(false);
  });

  it("refuses a kaat of 96 rati -- a whole tola -- or more", () => {
    expect(
      reason(priceEntry({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 96 }, BOARD)),
    ).toBe("kaat-too-high");
    // 11.664 g is NOT a cap any more: that was grams. As rati it is a fair kaat.
    expect(
      priceEntry({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 11.664 }, BOARD).ok,
    ).toBe(true);
  });
});

describe("priceEntry refuses rather than guesses", () => {
  it("prices nothing off the fallback board or with no board at all", () => {
    const input: PricingInput = { kind: "sale", purity: "22K", weightG: 10, perTola: null };
    expect(reason(priceEntry(input, FALLBACK_SNAPSHOT))).toBe("no-rate");
    expect(reason(priceEntry(input, undefined))).toBe("no-rate");
  });

  it("needs a weight above zero", () => {
    for (const weightG of [null, 0, -1, Number.NaN]) {
      expect(
        reason(priceEntry({ kind: "sale", purity: "22K", weightG, perTola: null }, BOARD)),
      ).toBe("no-weight");
    }
  });

  it("says no-rate when the board is missing the row it needs", () => {
    const no24: RateSnapshot = { ...BOARD, rates: BOARD.rates.filter((r) => r.karat !== "24K") };
    expect(
      reason(priceEntry({ kind: "purchase", purity: "24K", weightG: 10, perTola: 1 }, no24)),
    ).toBe("no-rate");
  });
});

describe("workingLine", () => {
  it("shows the sum the counter would do, polish and all", () => {
    expect(workingLine(priced({ kind: "sale", purity: "22K", weightG: 10, perTola: 0.5 }))).toBe(
      "10.000 g + polish 0.5 g/tola (0.429 g) = 10.429 g × 22K Rs 358,500/tola",
    );
  });

  it("names the 24K rate on a purchase, and the kaat in rati", () => {
    // 20 rati of a 96-rati tola is 20/96 x 11.664 = 2.430 g.
    expect(
      workingLine(priced({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 20 })),
    ).toBe("11.664 g − kaat 20 rati/tola (2.430 g) = 9.234 g × 24K Rs 397,000/tola");
  });

  it("leaves the adjustment out when there is none", () => {
    expect(
      workingLine(priced({ kind: "sale", purity: "22K", weightG: 11.664, perTola: null })),
    ).toBe("11.664 g × 22K Rs 358,500/tola");
  });
});

describe("entryNote", () => {
  const buy = priced({ kind: "purchase", purity: "22K", weightG: 11.664, perTola: 20 });
  const sale = priced({ kind: "sale", purity: "22K", weightG: 2, perTola: 2 });

  it("records the polish and the rate on a sale, without repeating the piece", () => {
    /* The piece -- category, purity, weight -- has columns of its own and the
       book prints it on the line above, so the note does not say it again. */
    expect(entryNote("", sale, sale.amount)).toBe("Polish 2 g/tola · Rate Rs 358,500/tola");
  });

  it("names the 24K rate on a purchase, and puts what was typed first", () => {
    expect(entryNote("Old bangles", buy, buy.amount)).toBe(
      "Old bangles · Kaat 20 rati/tola · Rate 24K Rs 397,000/tola",
    );
  });

  it("leaves the note as typed when the counter typed over the figure", () => {
    expect(entryNote("Old bangles", buy, buy.amount - 500)).toBe("Old bangles");
    expect(entryNote("", buy, buy.amount - 500)).toBe("");
  });

  it("leaves it as typed when there was no price at all", () => {
    expect(entryNote(" Cash ", null, 5000)).toBe("Cash");
  });
});

describe("a rate typed at the counter", () => {
  it("prices the sale at the typed rate and keeps the board's beside it", () => {
    // One tola exactly, so the figure is the rate.
    const sale = priced({
      kind: "sale",
      purity: "22K",
      weightG: 11.664,
      perTola: null,
      ratePerTola: 350000,
    });

    expect(sale.amount).toBe(350000);
    expect(sale.ratePerTola).toBe(350000);
    expect(sale.boardPerTola).toBe(358500);
    expect(sale.rateTyped).toBe(true);
    // Still the board's row: a typed rate changes the figure, not the purity.
    expect(sale.rateKarat).toBe("22K");
  });

  it("prices a purchase at the typed rate, after the kaat comes off", () => {
    // 11.664 g less 20/96 = 9.234 g of pure; / 11.664 x 400,000 = 316,666.67.
    const buy = priced({
      kind: "purchase",
      purity: "22K",
      weightG: 11.664,
      perTola: 20,
      ratePerTola: 400000,
    });

    expect(buy.pricedG).toBeCloseTo(9.234, 3);
    expect(buy.amount).toBe(316667);
    expect(buy.boardPerTola).toBe(397000);
    expect(buy.rateTyped).toBe(true);
  });

  it("treats a blank, a zero and a negative as the box left alone", () => {
    for (const typed of [null, 0, -100]) {
      const sale = priced({
        kind: "sale",
        purity: "22K",
        weightG: 11.664,
        perTola: null,
        ratePerTola: typed,
      });
      expect(sale.ratePerTola).toBe(358500);
      expect(sale.rateTyped).toBe(false);
    }
  });

  it("says the rate was typed rather than worked out, in the line and in the note", () => {
    const sale = priced({
      kind: "sale",
      purity: "21K",
      weightG: 11.664,
      perTola: null,
      ratePerTola: 300000,
    });

    /* 21K is a worked-out rate on the board, but this one did not come from
       there at all, so "worked out" would be untrue. */
    expect(workingLine(sale)).toContain("21K (typed) Rs 300,000/tola");
    expect(workingLine(sale)).not.toContain("worked out");
    expect(entryNote("Chain", sale, sale.amount)).toBe("Chain · Rate Rs 300,000/tola (typed)");
  });
});

describe("boardRateFor", () => {
  it("gives the selling rate for the purity on a sale", () => {
    expect(boardRateFor("sale", "22K", BOARD)).toEqual({
      karat: "22K",
      perTola: 358500,
      derived: false,
    });
  });

  it("marks a purity the board does not publish as worked out", () => {
    expect(boardRateFor("sale", "21K", BOARD)).toEqual({
      karat: "21K",
      perTola: 342100,
      derived: true,
    });
  });

  it("gives the 24K rate on a purchase, whatever the piece is", () => {
    expect(boardRateFor("purchase", "22K", BOARD)).toEqual({
      karat: "24K",
      perTola: 397000,
      derived: false,
    });
  });

  it("answers nothing without a board, and nothing for a sale with no purity", () => {
    expect(boardRateFor("sale", "22K", undefined)).toBeNull();
    expect(boardRateFor("sale", "", BOARD)).toBeNull();
  });
});
