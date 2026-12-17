import { describe, expect, it } from "vitest";

import type { PortfolioEntry } from "./portfolio";
import {
  boardRate,
  formFromEntry,
  fromGrams,
  goldValue,
  heldByPurity,
  readEntry,
  shortfallAfter,
  toGrams,
  toRatePerTola,
  type EntryForm,
} from "./portfolio-entry";
import { TOLA_IN_GRAMS, type RateSnapshot } from "./rates";

const TODAY = "2026-12-17";

const BOARD: RateSnapshot = {
  date: "2026-12-17",
  rates: [
    { karat: "24K", perGram: 34036, perTola: 397000 },
    { karat: "23.65K", perGram: 33522, perTola: 391000 },
    { karat: "22K", perGram: 30736, perTola: 358500 },
    { karat: "20K", perGram: 27949, perTola: 326000 },
  ],
};

function form(over: Partial<EntryForm> = {}): EntryForm {
  return {
    kind: "purchase",
    date: "2026-12-01",
    weight: 10,
    weightUnit: "g",
    purity: "22K",
    rate: 358500,
    rateUnit: "tola",
    amountPaid: 307356,
    making: 12000,
    other: null,
    counterparty: "",
    notes: "",
    ...over,
  };
}

function problem(over: Partial<EntryForm>, held = 0) {
  const read = readEntry(form(over), TODAY, held);
  return read.ok ? null : read.problem;
}

function entry(over: Partial<PortfolioEntry>): PortfolioEntry {
  return {
    id: "x",
    kind: "purchase",
    happened_on: "2026-01-01",
    weight_g: 10,
    purity: "22K",
    karat: 22,
    rate_per_tola_pkr: 1,
    amount_paid_pkr: 1,
    making_charges_pkr: 0,
    other_charges_pkr: 0,
    total_cost_pkr: 1,
    counterparty: null,
    notes: null,
    is_adjustment: false,
    created_at: "2026-01-01T00:00:00Z",
    ...over,
  } as PortfolioEntry;
}

describe("readEntry", () => {
  it("turns a purchase into the row the table takes", () => {
    const read = readEntry(form({ counterparty: "  Haji Sahib ", notes: " " }), TODAY);
    expect(read).toEqual({
      ok: true,
      entry: {
        kind: "purchase",
        happened_on: "2026-12-01",
        weight_g: 10,
        purity: "22K",
        rate_per_tola_pkr: 358500,
        amount_paid_pkr: 307356,
        making_charges_pkr: 12000,
        other_charges_pkr: 0,
        counterparty: "Haji Sahib",
        notes: null,
      },
    });
  });

  it("stores grams and a rate per tola whatever units were used", () => {
    const read = readEntry(
      form({ weight: 2, weightUnit: "tola", rate: 30736, rateUnit: "g" }),
      TODAY,
    );
    if (!read.ok) throw new Error(read.problem);
    expect(read.entry.weight_g).toBe(23.328);
    expect(read.entry.rate_per_tola_pkr).toBe(358498.56);
  });

  it("refuses a day it cannot read, before 1990, or after today", () => {
    expect(problem({ date: "" })).toBe("date");
    expect(problem({ date: "2026-02-30" })).toBe("date");
    expect(problem({ date: "1989-12-31" })).toBe("date");
    expect(problem({ date: "1990-01-01" })).toBeNull();
    expect(problem({ date: TODAY })).toBeNull();
    expect(problem({ date: "2026-12-18" })).toBe("future");
  });

  it("wants a weight above zero and within what the table allows", () => {
    expect(problem({ weight: null })).toBe("weight");
    expect(problem({ weight: 0 })).toBe("weight");
    expect(problem({ weight: -1 })).toBe("weight");
    expect(problem({ weight: 10_000.001 })).toBe("weight");
    expect(problem({ weight: 0.001 })).toBeNull();
  });

  it("does not sell more of a purity than is held", () => {
    const sale = { kind: "sale" as const, making: null };
    expect(problem({ ...sale, weight: 10 }, 10)).toBeNull();
    expect(problem({ ...sale, weight: 10.001 }, 10)).toBe("oversell");
    expect(problem({ ...sale, weight: 1 }, 0)).toBe("oversell");
    // One tola of a tola held: the conversion rounds, the check allows for it.
    expect(problem({ ...sale, weight: 1, weightUnit: "tola" }, TOLA_IN_GRAMS)).toBeNull();
  });

  it("files a purchase only at a purity on the list, and a sale at any it holds", () => {
    expect(problem({ purity: "" })).toBe("purity");
    expect(problem({ purity: "19K" })).toBe("purity");
    expect(problem({ kind: "sale", purity: "19K" }, 50)).toBeNull();
    expect(problem({ kind: "sale", purity: "25K" }, 50)).toBe("purity");
  });

  it("wants a rate, and an amount even if it is zero", () => {
    expect(problem({ rate: null })).toBe("rate");
    expect(problem({ rate: 0 })).toBe("rate");
    expect(problem({ rate: 1_000_001 })).toBe("rate");
    expect(problem({ amountPaid: null })).toBe("amount");
    expect(problem({ amountPaid: 0 })).toBeNull();
    expect(problem({ amountPaid: 100_000_001 })).toBe("amount");
  });

  it("reads making charges on a purchase only", () => {
    expect(problem({ making: -5 })).toBe("making");
    const sale = readEntry(form({ kind: "sale", making: 9999 }), TODAY, 50);
    if (!sale.ok) throw new Error(sale.problem);
    expect(sale.entry.making_charges_pkr).toBe(0);
  });

  it("keeps the counterparty and notes within the table's limits", () => {
    expect(problem({ counterparty: "x".repeat(81) })).toBe("counterparty");
    expect(problem({ counterparty: `  ${"x".repeat(80)}  ` })).toBeNull();
    expect(problem({ notes: "x".repeat(301) })).toBe("notes");
  });
});

describe("boardRate", () => {
  it("starts a purchase at the selling rate and a sale at the buying one", () => {
    expect(boardRate("purchase", "22K", BOARD)).toEqual({
      perTola: 358500,
      perGram: 30736,
      estimated: false,
    });
    expect(boardRate("sale", "20K", BOARD)).toMatchObject({ perTola: 326000, estimated: false });
  });

  it("marks a figure worked out from pathor, the 20K purchase included", () => {
    expect(boardRate("purchase", "21K", BOARD)?.estimated).toBe(true);
    expect(boardRate("purchase", "20K", BOARD)).toMatchObject({ estimated: true });
    expect(boardRate("purchase", "20K", BOARD)?.perTola).not.toBe(326000);
  });

  it("offers nothing without a published board", () => {
    expect(boardRate("purchase", "22K", undefined)).toBeNull();
    expect(boardRate("purchase", "22K", { ...BOARD, date: "" })).toBeNull();
    expect(boardRate("purchase", "", BOARD)).toBeNull();
  });
});

describe("the units", () => {
  it("goes between grams and tola and back", () => {
    expect(toGrams(1, "tola")).toBe(11.664);
    expect(fromGrams(11.6638, "tola")).toBe(1);
    expect(fromGrams(10.12345, "g")).toBe(10.123);
    expect(toRatePerTola(30000, "g")).toBe(349914);
  });

  it("values the gold at the rate typed, to the rupee", () => {
    expect(goldValue(TOLA_IN_GRAMS, 358500)).toBe(358500);
    expect(goldValue(10, 358500)).toBe(307361);
  });
});

describe("heldByPurity", () => {
  it("lists only what is held now, after the sales", () => {
    const held = heldByPurity([
      entry({ purity: "22K", weight_g: 10 }),
      entry({ purity: "24K", weight_g: 5 }),
      entry({ kind: "sale", purity: "24K", weight_g: 5, happened_on: "2026-02-01" }),
      entry({ kind: "sale", purity: "22K", weight_g: 4, happened_on: "2026-02-01" }),
    ]);
    expect([...held.entries()]).toEqual([["22K", 6]]);
  });
});

describe("heldByPurity, leaving one entry out", () => {
  it("puts a sale's own gold back on offer while that sale is being corrected", () => {
    const book = [
      entry({ id: "p", purity: "22K", weight_g: 10 }),
      entry({ id: "s", kind: "sale", purity: "22K", weight_g: 4, happened_on: "2026-02-01" }),
    ];
    expect(heldByPurity(book).get("22K")).toBe(6);
    expect(heldByPurity(book, "s").get("22K")).toBe(10);
  });
});

describe("formFromEntry", () => {
  it("gives back an entry that saves unchanged, to the milligram and the paisa", () => {
    /* Ten grams is 0.857 tola. Shown in tola and saved back, it would be
     * 9.996 g: the form opens in grams for exactly this reason. */
    const saved = entry({
      kind: "purchase",
      happened_on: "2026-03-04",
      weight_g: "10.000",
      purity: "22K",
      rate_per_tola_pkr: "358500.00",
      amount_paid_pkr: "307356.00",
      making_charges_pkr: "12000.00",
      other_charges_pkr: "0.00",
      counterparty: "Lahore",
      notes: "Set",
    });

    const read = readEntry(formFromEntry(saved), TODAY);
    expect(read).toEqual({
      ok: true,
      entry: {
        kind: "purchase",
        happened_on: "2026-03-04",
        weight_g: 10,
        purity: "22K",
        rate_per_tola_pkr: 358500,
        amount_paid_pkr: 307356,
        making_charges_pkr: 12000,
        other_charges_pkr: 0,
        counterparty: "Lahore",
        notes: "Set",
      },
    });
  });

  it("leaves a charge of nothing as an empty box rather than a zero to clear", () => {
    const boxes = formFromEntry(entry({ making_charges_pkr: 0, other_charges_pkr: "0.00" }));
    expect(boxes.making).toBeNull();
    expect(boxes.other).toBeNull();
    expect(boxes.weightUnit).toBe("g");
    expect(boxes.rateUnit).toBe("tola");
  });
});

describe("shortfallAfter", () => {
  const book = [
    entry({ id: "a", purity: "22K", weight_g: 10 }),
    entry({ id: "b", purity: "22K", weight_g: 5, happened_on: "2026-01-05" }),
    entry({ id: "s", kind: "sale", purity: "22K", weight_g: 12, happened_on: "2026-02-01" }),
    entry({ id: "c", purity: "24K", weight_g: 3 }),
  ];
  const as = (id: string, over: Partial<PortfolioEntry>) => {
    const e = { ...book.find((x) => x.id === id)!, ...over };
    return {
      kind: e.kind,
      happened_on: e.happened_on,
      weight_g: Number(e.weight_g),
      purity: e.purity,
      rate_per_tola_pkr: 1,
      amount_paid_pkr: 1,
      making_charges_pkr: 0,
      other_charges_pkr: 0,
      counterparty: null,
      notes: null,
    };
  };

  it("refuses deleting a purchase that a later sale came out of", () => {
    expect(shortfallAfter(book, "a", null)).toBe("22K");
    // 24K was never sold from, and a sale can always go.
    expect(shortfallAfter(book, "c", null)).toBeNull();
    expect(shortfallAfter(book, "s", null)).toBeNull();
  });

  it("refuses cutting a purchase below what has been sold out of it, to the milligram", () => {
    expect(shortfallAfter(book, "a", as("a", { weight_g: 7 }))).toBeNull();
    expect(shortfallAfter(book, "a", as("a", { weight_g: 6.999 }))).toBe("22K");
  });

  it("refuses moving a purchase to another purity when its own was sold from", () => {
    expect(shortfallAfter(book, "b", as("b", { purity: "24K" }))).toBe("22K");
  });

  it("refuses raising a sale past what is held, and allows it up to the gram", () => {
    expect(shortfallAfter(book, "s", as("s", { weight_g: 15 }))).toBeNull();
    expect(shortfallAfter(book, "s", as("s", { weight_g: 15.001 }))).toBe("22K");
  });
});
