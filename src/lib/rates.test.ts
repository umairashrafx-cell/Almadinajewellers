import { describe, expect, test, vi } from "vitest";

import {
  FALLBACK_SNAPSHOT,
  GOLD_KARATS,
  TOLA_IN_GRAMS,
  buyingRateFor,
  formatRateDate,
  formatRateStamp,
  formatRateTimestamp,
  goldForCash,
  goldOnly,
  metalValue,
  perGramFromTola,
  rateAgeDays,
  rateAgeNote,
  rateBoard,
  rateCards,
  rateFor,
  rateStampParts,
  roundRateToHundred,
  sellingRateFor,
  typedRate,
  type RateSnapshot,
} from "@/lib/rates";

/**
 * A day's board, shaped like one the shop actually published.
 *
 * Real figures rather than round ones on purpose: the per-tola and per-gram
 * columns here are a genuine pair out of the table, so the derivation test
 * below checks agreement with something the shop stood behind rather than
 * with arithmetic invented for the test.
 */
const BOARD: RateSnapshot = {
  date: "2026-11-02",
  publishedAt: "2026-11-02T07:12:00.000Z",
  rates: [
    { karat: "24K", perTola: 409500, perGram: 35109 },
    { karat: "23.65K", perTola: 403500, perGram: 34594 },
    { karat: "22K", perTola: 370000, perGram: 31722 },
    /*
     * The buying row, which every real snapshot carries and this fixture used
     * not to. Its absence is why nothing caught buyingRateFor re-deriving it.
     *
     * 341,300 is what the piece rate gives (409,500 x 20/24), and it is
     * deliberately NOT what pathor gives (403,500 x 20/24 = 336,300), because
     * that five-thousand-rupee spread is the real one: the shop typed the
     * buying row off the piece rate for most of September 2026. A fixture
     * where the two derivations agreed would pass whether or not this function
     * reads the published figure.
     */
    { karat: "20K", perTola: 341300, perGram: 29261 },
    { karat: "999", perTola: 5400, perGram: 463 },
  ],
};

const row = (karat: string) => BOARD.rates.find((r) => r.karat === karat)!;

const withoutSilver: RateSnapshot = {
  ...BOARD,
  rates: BOARD.rates.filter((r) => r.karat !== "999"),
};

describe("the tola", () => {
  test("is 11.6638 grams", () => {
    // Every price on the site and in the app is built on this one number.
    expect(TOLA_IN_GRAMS).toBe(11.6638);
  });

  test("derives the per-gram column the shop published", () => {
    // Per-gram is never typed in; it is derived from per-tola so the two can
    // never disagree. If this fails, the board is quoting two different
    // prices for the same metal.
    for (const rate of BOARD.rates) {
      expect(perGramFromTola(rate.perTola)).toBe(rate.perGram);
    }
  });
});

describe("rounding a rate", () => {
  test("goes to the nearest hundred, not down", () => {
    expect(roundRateToHundred(442354)).toBe(442400);
    expect(roundRateToHundred(442349)).toBe(442300);
  });

  test("rounds a half up", () => {
    expect(roundRateToHundred(442350)).toBe(442400);
  });

  test("leaves a round figure alone", () => {
    expect(roundRateToHundred(409500)).toBe(409500);
  });
});

describe("what a weight is worth", () => {
  test("prices a tola off the published per-tola figure", () => {
    // Not by way of per-gram. One tola has to come back as the number on the
    // board, because that is the arithmetic a buyer checks first.
    expect(metalValue(1, "tola", row("24K")).value).toBe(409500);

    // Going through per-gram would land here instead, a few rupees out.
    expect(Math.round(TOLA_IN_GRAMS * row("24K").perGram)).not.toBe(409500);
  });

  test("prices grams off the per-gram figure", () => {
    expect(metalValue(10, "g", row("22K")).value).toBe(317220);
  });

  test("reports both units whichever was typed", () => {
    const inGrams = metalValue(TOLA_IN_GRAMS, "g", row("24K"));
    expect(inGrams.grams).toBe(TOLA_IN_GRAMS);
    expect(inGrams.tolas).toBeCloseTo(1, 10);

    const inTolas = metalValue(2, "tola", row("24K"));
    expect(inTolas.grams).toBeCloseTo(2 * TOLA_IN_GRAMS, 10);
    expect(inTolas.tolas).toBe(2);
  });

  test("is zero for nothing", () => {
    expect(metalValue(0, "g", row("24K")).value).toBe(0);
  });
});

describe("how much gold a sum buys", () => {
  test("gives a tola for the price of a tola, in both units", () => {
    const gold = goldForCash(409500, row("24K"));
    expect(gold.tolas).toBe(1);
    expect(gold.grams).toBe(11.664);
  });

  test("gives back the grams that sum was the price of", () => {
    // 10 g of 22K is Rs 317,220 in the calculator's other direction.
    expect(goldForCash(317220, row("22K")).grams).toBe(10);
  });

  test("answers to the nearest thousandth of each unit", () => {
    // 500,000 / 31,722 = 15.76193… and 500,000 / 370,000 = 1.35135…
    expect(goldForCash(500000, row("22K"))).toEqual({ grams: 15.762, tolas: 1.351 });
  });

  test("costs the sum asked about, to within half a thousandth", () => {
    const rate = row("22K");
    for (const cash of [1000, 99999, 500000, 1234567]) {
      const { grams, tolas } = goldForCash(cash, rate);
      expect(Math.abs(grams * rate.perGram - cash)).toBeLessThanOrEqual(rate.perGram / 2000 + 1e-6);
      expect(Math.abs(tolas * rate.perTola - cash)).toBeLessThanOrEqual(rate.perTola / 2000 + 1e-6);
    }
  });
});

describe("a rate somebody typed", () => {
  test("derives the gram from the tola, the way the published rows are", () => {
    expect(typedRate("22K", 370000)).toEqual({
      karat: "22K",
      perTola: 370000,
      perGram: perGramFromTola(370000),
    });
  });

  test("is no rate at all when a gram of it rounds to nothing", () => {
    // The first digit of 370000 is a rate of Rs. 3, and dividing by its gram
    // would put an infinite weight on the screen.
    expect(typedRate("22K", 3)).toBeUndefined();
    expect(typedRate("22K", 0)).toBeUndefined();
  });
});

describe("the board", () => {
  test("shows the gold rows in order and leaves silver off", () => {
    expect(goldOnly(BOARD).map((r) => r.karat)).toEqual([...GOLD_KARATS]);
  });

  test("keeps a row that has no rate yet", () => {
    // Silver with no published figure still holds its place. A row that
    // vanishes reads as "we do not deal in this".
    const silver = rateBoard(withoutSilver).find((r) => r.karat === "999");
    expect(silver).toBeDefined();
    expect(silver?.rate).toBeUndefined();
  });

  test("drops an unpublished row from the cards", () => {
    // Cards go the other way: one reading "—" invites the reader to wonder
    // whether the shop forgot.
    expect(rateCards(withoutSilver).map((c) => c.karat)).toEqual([...GOLD_KARATS]);
  });

  test("names the metals the way the counter does", () => {
    const cards = rateCards(BOARD);
    expect(cards.find((c) => c.karat === "24K")?.label).toBe("Gold Piece");
    expect(cards.find((c) => c.karat === "23.65K")?.label).toBe("Gold Pathor");
    expect(cards.find((c) => c.karat === "999")?.label).toBe("Silver");
  });

  test("finds nothing in a board that is not there", () => {
    expect(rateFor(undefined, "22K")).toBeUndefined();
    expect(rateFor(BOARD, "14K")).toBeUndefined();
  });
});

describe("quoting a purity", () => {
  test("returns a published row exactly as published", () => {
    // 22K is a price the shop set. It is never re-derived.
    expect(sellingRateFor(BOARD, "22K")?.perTola).toBe(370000);
    expect(buyingRateFor(BOARD, "22K")?.perTola).toBe(370000);
  });

  test("pays the published buying rate, not one worked out from pathor", () => {
    /*
     * BUY_KARAT is published every morning and only kept off the board, so on
     * the buying side it is a figure the shop set rather than one to derive.
     * BuyingRates and the calculator below it both read this function.
     *
     * 336,300 is what pathor would have given. If this ever comes back as
     * that, the page is quoting a seller a figure the shop did not set.
     */
    expect(buyingRateFor(BOARD, "20K")?.perTola).toBe(341300);
    expect(buyingRateFor(BOARD, "20K")?.perTola).not.toBe(336300);
    expect(buyingRateFor(BOARD, "20K")?.perGram).toBe(row("20K").perGram);
  });

  test("still works 20K out from pathor on the selling side", () => {
    /*
     * The other half of the decision above, and the more important half.
     *
     * There is no published 20K SELLING rate — the published row is what the
     * shop PAYS. Handing it to a buyer would quote them the price the shop
     * buys at instead of the price it sells at, which is a far worse error
     * than the hundreds this pair of tests is about. So the selling side goes
     * on deriving, and the two functions disagree about 20K on purpose.
     */
    expect(sellingRateFor(BOARD, "20K")?.perTola).toBe(336300);
    expect(sellingRateFor(BOARD, "20K")?.perTola).not.toBe(buyingRateFor(BOARD, "20K")?.perTola);
  });

  test("falls back to deriving a buying rate the shop has not published", () => {
    // A snapshot from before the buying row existed, or a day it was missed.
    // Better a labelled estimate than nothing on the one page a seller reads.
    const withoutBuyRow: RateSnapshot = {
      ...BOARD,
      rates: BOARD.rates.filter((r) => r.karat !== "20K"),
    };
    expect(buyingRateFor(withoutBuyRow, "20K")?.perTola).toBe(336300);
  });

  test("works an unpublished purity from pathor", () => {
    // 403,500 x 21/24 = 353,062.5, to the nearest hundred.
    expect(sellingRateFor(BOARD, "21K")?.perTola).toBe(353100);
    // 403,500 x 18/24 = 302,625.
    expect(sellingRateFor(BOARD, "18K")?.perTola).toBe(302600);
  });

  test("prices a hallmark no button offers", () => {
    // 19.5K exists on real jewellery even though nothing on screen lists it.
    expect(sellingRateFor(BOARD, "19.5K")?.perTola).toBe(327800);
  });

  test("derives per-gram from the derived per-tola", () => {
    const derived = sellingRateFor(BOARD, "21K")!;
    expect(derived.perGram).toBe(perGramFromTola(derived.perTola));
  });

  test("treats 23.650K as the published 23.65K row", () => {
    // Canonicalised, so a trailing zero cannot re-derive a rate that is
    // already on the board and land a hundred rupees away from it.
    expect(sellingRateFor(BOARD, "23.650K")?.perTola).toBe(403500);
  });

  test("refuses anything that is not a gold purity", () => {
    // A purity that cannot exist, silver's mark, and plain rubbish. Each of
    // these would otherwise become an invented quote.
    for (const bad of ["25K", "999", "0K", "abc", "", "K", "-22K"]) {
      expect(sellingRateFor(BOARD, bad)).toBeUndefined();
      expect(buyingRateFor(BOARD, bad)).toBeUndefined();
    }
  });

  test("quotes nothing from the fallback figures", () => {
    // The fallback exists so a rate band never renders empty. Quoting a
    // customer from it would put a price on the page that nobody set.
    expect(sellingRateFor(FALLBACK_SNAPSHOT, "22K")).toBeUndefined();
    expect(buyingRateFor(FALLBACK_SNAPSHOT, "21K")).toBeUndefined();
    expect(sellingRateFor(undefined, "22K")).toBeUndefined();
  });
});

describe("the shop's clock", () => {
  test("reads a publish time in Mandi Bahauddin, not in the reader's city", () => {
    // 07:12 UTC is 12:12 pm in Pakistan. A customer in London has to see the
    // moment the shop set the price, not their own afternoon.
    const parts = rateStampParts(BOARD.publishedAt!);
    expect(parts?.date).toBe("02 November 2026");
    expect(parts?.time).toMatch(/^12:12\s*pm$/i);
  });

  test("asks for the clock that says 12, not the one that says 0", () => {
    // Android's WebView reads `hour12: true` with en-GB as the 0-11 clock and
    // printed a noon board as "0:27 pm". Node reads it as 1-12, so checking
    // the output here cannot catch that; checking what is asked for can.
    const spy = vi.spyOn(Date.prototype, "toLocaleTimeString");
    try {
      rateStampParts(BOARD.publishedAt!);
      const options = spy.mock.calls[0]?.[1];
      expect(options?.hourCycle).toBe("h12");
      expect(options).not.toHaveProperty("hour12");
    } finally {
      spy.mockRestore();
    }
  });

  test("reads the minutes after midnight as 12, not 0", () => {
    // 19:15 UTC is a quarter past midnight in Pakistan.
    expect(rateStampParts("2026-11-25T19:15:00Z")?.time).toMatch(/^12:15\s*am$/i);
  });

  test("labels the zone so a bare time cannot be misread", () => {
    expect(formatRateTimestamp(BOARD.publishedAt!)).toMatch(
      /^02 November 2026 at 12:12\s*pm PKT$/i,
    );
  });

  test("says nothing it cannot read", () => {
    expect(rateStampParts("not a date")).toBeUndefined();
    expect(formatRateTimestamp("not a date")).toBe("");
    expect(formatRateDate("")).toBe("");
  });

  test("keeps a plain date on its own day", () => {
    // Parsed at UTC noon, so no timezone can roll it back to the 1st.
    expect(formatRateDate("2026-11-02")).toBe("02 November 2026");
  });

  test("falls back to the date when there is no publish time", () => {
    const { publishedAt: _unused, ...undated } = BOARD;
    expect(formatRateStamp(undated)).toBe("02 November 2026");
    expect(formatRateStamp(BOARD)).toMatch(/12:12\s*pm PKT$/i);
  });
});

describe("how old the board is", () => {
  // The board is dated 2 November 2026.
  const atKarachi = (iso: string) => new Date(iso);

  test("is nothing on the day it was set", () => {
    // 06:00 UTC is 11 in the morning in Mandi Bahauddin, same day.
    expect(rateAgeDays(BOARD, atKarachi("2026-11-02T06:00:00Z"))).toBe(0);
    expect(rateAgeNote(BOARD, atKarachi("2026-11-02T06:00:00Z"))).toBeUndefined();
  });

  test("turns over at midnight in the shop, not in UTC", () => {
    // 19:30 UTC is half past midnight on the 3rd in Pakistan. In UTC it is
    // still the 2nd, and counting there would call this morning's board
    // today's for another five hours.
    expect(rateAgeDays(BOARD, atKarachi("2026-11-02T19:30:00Z"))).toBe(1);
    expect(rateAgeNote(BOARD, atKarachi("2026-11-02T19:30:00Z"))).toMatch(/^Set yesterday\./);
  });

  test("counts whole days, not hours", () => {
    expect(rateAgeDays(BOARD, atKarachi("2026-11-05T06:00:00Z"))).toBe(3);
    expect(rateAgeNote(BOARD, atKarachi("2026-11-05T06:00:00Z"))).toMatch(/^Set 3 days ago\./);
  });

  test("says to confirm before ordering", () => {
    // Every price on the site is rebuilt from this board, so an old one means
    // old prices. The line has to be useful, not just true.
    expect(rateAgeNote(BOARD, atKarachi("2026-11-05T06:00:00Z"))).toContain("confirm");
  });

  test("never reads as negative when a clock disagrees", () => {
    expect(rateAgeDays(BOARD, atKarachi("2026-10-30T06:00:00Z"))).toBe(0);
    expect(rateAgeNote(BOARD, atKarachi("2026-10-30T06:00:00Z"))).toBeUndefined();
  });

  test("says nothing about figures nobody published", () => {
    // The fallback carries no date, and an age invented for it would be worse
    // than no age at all.
    expect(rateAgeDays(FALLBACK_SNAPSHOT)).toBeUndefined();
    expect(rateAgeNote(FALLBACK_SNAPSHOT)).toBeUndefined();
    expect(rateAgeDays(undefined)).toBeUndefined();
    expect(rateAgeNote(undefined)).toBeUndefined();
  });
});
