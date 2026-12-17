import { describe, expect, it } from "vitest";

import type { LedgerEntry } from "./customers";
import type { PortfolioEntry } from "./portfolio";
import { portfolioCardHeight, statementCardHeight } from "./share-card";

/**
 * How tall a statement card comes out.
 *
 * Arithmetic, not drawing, which is why it is exported and why this can be
 * tested without a canvas. It matters because the canvas is allocated to this
 * figure BEFORE anything is drawn into it: measure a card for one metal row
 * and draw two, and the last entries fall off the bottom edge of a picture the
 * customer has already been sent.
 */

function entry(over: Partial<LedgerEntry> & Pick<LedgerEntry, "kind">): LedgerEntry {
  return {
    id: over.id ?? Math.random().toString(36).slice(2),
    kind: over.kind,
    amount_pkr: over.amount_pkr ?? 0,
    signed_amount_pkr: over.signed_amount_pkr ?? 0,
    happened_on: over.happened_on ?? "2026-12-01",
    description: over.description ?? null,
    gold_category: over.gold_category ?? null,
    purity: over.purity ?? null,
    weight_g: over.weight_g ?? null,
    signed_weight_g: over.signed_weight_g ?? 0,
    signed_silver_g: over.signed_silver_g ?? 0,
  };
}

const SALE = entry({ kind: "sale", amount_pkr: 100000, signed_amount_pkr: 100000 });
const GOLD = entry({ kind: "gold_in", weight_g: 23.328, signed_weight_g: 23.328 });
const SILVER = entry({ kind: "silver_in", weight_g: 116.64, signed_silver_g: 116.64 });

describe("statementCardHeight", () => {
  it("keeps the panel one height, whether metal is held or not", () => {
    /* The panel is the account screen's balance card: three equal parts,
       rupees, sona and chandi, there whether or not there is any. So a book
       with metal in it is taller than one without only by the entries that
       put it there -- never by a row that appears under the balance. */
    expect(statementCardHeight([SALE, GOLD])).toBe(statementCardHeight([SALE, SALE]));
    expect(statementCardHeight([SALE, GOLD, SILVER])).toBe(statementCardHeight([SALE, SALE, SALE]));
  });

  it("measures a metal balance taken back to nothing like any other two entries", () => {
    const out = entry({ kind: "gold_out", weight_g: 23.328, signed_weight_g: -23.328 });
    // 23.328 in and 23.328 out: the shop holds nothing, and the part saying so
    // takes the room it always takes.
    expect(statementCardHeight([GOLD, out])).toBe(statementCardHeight([SALE, SALE]));
  });

  it("makes room for chandi on a book that has only ever seen rupees", () => {
    expect(statementCardHeight([SILVER])).toBe(statementCardHeight([SALE]));
  });

  it("is shortest on an empty book and never zero", () => {
    const empty = statementCardHeight([]);
    expect(empty).toBeGreaterThan(0);
    expect(empty).toBeLessThan(statementCardHeight([SALE]));
  });

  it("stops growing once the book is longer than the statement shows", () => {
    const many = Array.from({ length: 40 }, () => SALE);
    const capped = statementCardHeight(many);
    expect(capped).toBe(statementCardHeight([...many, SALE, SALE]));
  });
});

describe("a card with rows of a kind the form no longer offers", () => {
  it("measures them as ordinary money rows, so none falls off the picture", () => {
    /* The card -- and the PDF, which is the card on a page -- must still make
       room for charge, deduction and discount rows filed before they moved
       inside the sale and the purchase. */
    const old = (["charge", "deduction", "discount"] as const).map((kind) =>
      entry({ kind, amount_pkr: 1000, signed_amount_pkr: kind === "discount" ? -1000 : 1000 }),
    );
    expect(statementCardHeight([SALE, ...old])).toBe(statementCardHeight([SALE, SALE, SALE, SALE]));
  });
});

describe("portfolioCardHeight", () => {
  let n = 0;
  const pf = (over: Partial<PortfolioEntry>): PortfolioEntry =>
    ({
      id: `p${++n}`,
      kind: "purchase",
      happened_on: "2026-12-01",
      weight_g: 10,
      purity: "22K",
      karat: 22,
      rate_per_tola_pkr: 358500,
      amount_paid_pkr: 307356,
      making_charges_pkr: 0,
      other_charges_pkr: 0,
      total_cost_pkr: 307356,
      counterparty: null,
      notes: null,
      is_adjustment: false,
      created_at: `2026-12-01T00:00:${String(n % 60).padStart(2, "0")}Z`,
      ...over,
    }) as PortfolioEntry;

  it("makes room for one line per purity still held, and none for one sold out", () => {
    const one = portfolioCardHeight([pf({}), pf({})]);
    const two = portfolioCardHeight([pf({}), pf({ purity: "24K" })]);
    expect(two - one).toBe(50);

    const soldOut = portfolioCardHeight([
      pf({ purity: "24K" }),
      pf({ kind: "sale", purity: "24K", happened_on: "2026-12-02" }),
    ]);
    // Same two rows, and no purity block at all.
    expect(soldOut).toBeLessThan(one);
  });

  it("stops growing once the book is longer than the statement shows", () => {
    const many = Array.from({ length: 30 }, () => pf({}));
    expect(portfolioCardHeight(many)).toBe(portfolioCardHeight([...many, pf({}), pf({})]));
  });

  it("is shortest on an empty book and never zero", () => {
    expect(portfolioCardHeight([])).toBeGreaterThan(0);
    expect(portfolioCardHeight([])).toBeLessThan(portfolioCardHeight([pf({})]));
  });
});
