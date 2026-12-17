import { describe, expect, test } from "vitest";

import {
  crossingFilter,
  rateCrossings,
  summarisePieces,
  summariseRates,
  summariseTarget,
} from "./index.ts";

/**
 * What a customer reads on their lock screen.
 *
 * The function around these is network and secrets, and is not run here. The
 * wording is plain functions over what a trigger posted, and it is the part a
 * customer sees — so it is the part worth pinning.
 */
describe("the rate notification", () => {
  const record = {
    rate_date: "2026-11-13",
    rates: [
      { karat: "22K", per_tola_pkr: 372000, per_gram_pkr: 31893 },
      { karat: "23.65K", per_tola_pkr: 406000, per_gram_pkr: 34809 },
      { karat: "24K", per_tola_pkr: 412000, per_gram_pkr: 35323 },
      { karat: "Silver", per_tola_pkr: 4200, per_gram_pkr: 360 },
    ],
  };

  test("quotes 24K and 22K per tola, in that order, and never the silver", () => {
    const { body } = summariseRates(record);
    expect(body).toBe("24K Rs. 412,000  ·  22K Rs. 372,000 per tola");
  });

  test("says it is the morning's board on the first publish", () => {
    expect(summariseRates(record).title).toBe("Today's gold rate is in");
  });

  test("says it is a change on a later save, with the same figures set out the same way", () => {
    const first = summariseRates(record);
    const changed = summariseRates(record, true);

    expect(changed.title).toBe("The gold rate has changed");
    expect(changed.body).toBe(first.body);
  });

  test("falls back to whatever gold was published when neither headline karat was", () => {
    const { body } = summariseRates({ rates: [{ karat: "23.65K", per_tola_pkr: 406000 }] });
    expect(body).toBe("23.65K Rs. 406,000 per tola");
  });

  test("invents no figure when none arrived", () => {
    expect(summariseRates({}).body).toBe("Tap to see the day's rates.");
    expect(summariseRates({ rates: [] }, true).body).toBe("Tap to see the new rates.");
  });
});

describe("the new-pieces notification", () => {
  test("names one piece and the collection the shop filed it under", () => {
    expect(summarisePieces({ count: 1, name: "Amna Polki Set", category: "Bridal Sets" })).toEqual({
      title: "New at Al-Madina Jewellers",
      body: "Amna Polki Set · Bridal Sets. Tap to see it.",
    });
  });

  test("names the first and counts the rest", () => {
    expect(summarisePieces({ count: 2, name: "Amna Polki Set" }).body).toBe(
      "Amna Polki Set and 1 more piece. Tap to see them.",
    );
    expect(
      summarisePieces({ count: 12, name: "Amna Polki Set", category: "Bridal Sets" }).body,
    ).toBe("Amna Polki Set and 11 more pieces. Tap to see them.");
  });

  test("leaves the collection out when there is none to name", () => {
    expect(summarisePieces({ count: 1, name: "Amna Polki Set", category: null }).body).toBe(
      "Amna Polki Set. Tap to see it.",
    );
  });

  test("says only that pieces arrived when it was not told which", () => {
    // No name is no description: nothing is made up to fill the line.
    for (const record of [{}, { count: 3 }, { name: "   " }, { name: null }]) {
      expect(summarisePieces(record).body).toBe("New pieces have arrived. Tap to see them.");
    }
  });
});

describe("rate targets", () => {
  const board = (k24: number, k22: number) => [
    { karat: "22K", per_tola_pkr: k22, per_gram_pkr: Math.round(k22 / 11.6638) },
    { karat: "23.65K", per_tola_pkr: 400000, per_gram_pkr: 34294 },
    { karat: "24K", per_tola_pkr: k24, per_gram_pkr: Math.round(k24 / 11.6638) },
  ];

  test("finds nothing to cross when the trigger is older and posts no previous figures", () => {
    expect(rateCrossings({ rate_date: "2026-12-18", rates: board(402000, 363000) })).toEqual([]);
  });

  test("names each quoted karat that moved, from what to what", () => {
    expect(
      rateCrossings({
        rates: board(398000, 360000),
        previous: [
          { karat: "22K", per_tola_pkr: 363000 },
          { karat: "24K", per_tola_pkr: 398000 },
        ],
      }),
    ).toEqual([{ karat: "22K", before: 363000, now: 360000 }]);
  });

  test("leaves out a karat this save did not touch, so it cannot cross anything", () => {
    expect(
      rateCrossings({
        rates: board(405000, 363000),
        previous: [{ karat: "24K", per_tola_pkr: 402000 }],
      }),
    ).toEqual([{ karat: "24K", before: 402000, now: 405000 }]);
  });

  test("ignores silver, 23.65K, and figures it cannot read", () => {
    expect(
      rateCrossings({
        rates: [
          { karat: "Silver", per_tola_pkr: 4300 },
          { karat: "23.65K", per_tola_pkr: 401000 },
          { karat: "22K", per_tola_pkr: Number.NaN },
        ],
        previous: [
          { karat: "Silver", per_tola_pkr: 4200 },
          { karat: "23.65K", per_tola_pkr: 400000 },
          { karat: "22K", per_tola_pkr: 363000 },
        ],
      }),
    ).toEqual([]);
  });

  /** Which of these targets a crossing reaches, by the bounds the filter asks for. */
  function reached(filter: string, direction: "below" | "above", targets: number[]): number[] {
    const fields = new URLSearchParams(filter);
    if (fields.get("rate_target_direction") !== `eq.${direction}`) return [];
    const bounds = fields.getAll("rate_target_pkr").map((bound) => {
      const [op, value] = bound.split(".");
      return { op, value: Number(value) };
    });
    return targets.filter((target) =>
      bounds.every(({ op, value }) =>
        op === "gte"
          ? target >= value
          : op === "gt"
            ? target > value
            : op === "lte"
              ? target <= value
              : target < value,
      ),
    );
  }

  test("a fall reaches the 'below' targets between the old figure and the new, the new one included", () => {
    const filter = crossingFilter({ karat: "22K", before: 360000, now: 355000 });
    expect(new URLSearchParams(filter).get("rate_target_karat")).toBe("eq.22K");
    expect(reached(filter, "below", [350000, 355000, 358000, 360000, 365000])).toEqual([
      355000, 358000,
    ]);
    expect(reached(filter, "above", [355000, 358000])).toEqual([]);
  });

  test("a rise reaches the 'above' targets between the old figure and the new, the new one included", () => {
    const filter = crossingFilter({ karat: "24K", before: 400000, now: 405000 });
    expect(reached(filter, "above", [399000, 400000, 402500, 405000, 406000])).toEqual([
      402500, 405000,
    ]);
    expect(reached(filter, "below", [402500])).toEqual([]);
  });

  test("tells the phone its karat, the new figure and its own target", () => {
    expect(summariseTarget({ karat: "22K", before: 360000, now: 355000 }, 356000)).toEqual({
      title: "22K has fallen to your target",
      body: "22K Rs. 355,000 per tola  ·  your target Rs. 356,000",
    });
    expect(summariseTarget({ karat: "24K", before: 400000, now: 405000 }, 405000).title).toBe(
      "24K has risen to your target",
    );
  });
});
