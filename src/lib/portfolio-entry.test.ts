import { describe, expect, it } from "vitest";

import type { PortfolioEntry } from "./portfolio";
import {
  boardRate,
  fromGrams,
  goldValue,
  heldByPurity,
  readEntry,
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
