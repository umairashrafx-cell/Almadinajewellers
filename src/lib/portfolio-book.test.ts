import { describe, expect, it } from "vitest";

import type { PortfolioEntry } from "./portfolio";
import {
  auditChanges,
  auditSubject,
  auditTrail,
  findEntries,
  isFiltered,
  NO_FILTER,
  type AuditRow,
} from "./portfolio-book";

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

const BOOK = [
  entry({ id: "a", happened_on: "2025-11-02", counterparty: "Al-Madina", notes: "Wedding set" }),
  entry({ id: "b", happened_on: "2026-03-10", counterparty: "Lahore jeweller", notes: null }),
  entry({
    id: "c",
    kind: "sale",
    happened_on: "2026-03-10",
    created_at: "2026-03-10T09:00:00Z",
    counterparty: null,
    notes: "Sold the bangles",
  }),
  entry({ id: "d", happened_on: "2026-12-01", counterparty: "al-madina", notes: "Ring" }),
];

const ids = (entries: PortfolioEntry[]) => entries.map((e) => e.id);

describe("findEntries", () => {
  it("lists the whole book newest first, same-day entries in the order they were filed", () => {
    expect(ids(findEntries(BOOK, NO_FILTER))).toEqual(["d", "c", "b", "a"]);
  });

  it("finds by who it was with and by the notes, case ignored, every word required", () => {
    expect(ids(findEntries(BOOK, { ...NO_FILTER, query: "AL-MADINA" }))).toEqual(["d", "a"]);
    expect(ids(findEntries(BOOK, { ...NO_FILTER, query: "bangles" }))).toEqual(["c"]);
    expect(ids(findEntries(BOOK, { ...NO_FILTER, query: "  madina   wedding " }))).toEqual(["a"]);
    expect(ids(findEntries(BOOK, { ...NO_FILTER, query: "karachi" }))).toEqual([]);
  });

  it("keeps the dates at both ends of the range", () => {
    const march = findEntries(BOOK, { query: "", from: "2026-03-10", to: "2026-03-10" });
    expect(ids(march)).toEqual(["c", "b"]);
    expect(ids(findEntries(BOOK, { query: "", from: "2026-01-01", to: null }))).toEqual([
      "d",
      "c",
      "b",
    ]);
    expect(ids(findEntries(BOOK, { query: "", from: null, to: "2025-12-31" }))).toEqual(["a"]);
  });

  it("says when anything narrows the list", () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, query: "   " })).toBe(false);
    expect(isFiltered({ ...NO_FILTER, query: "ring" })).toBe(true);
    expect(isFiltered({ ...NO_FILTER, to: "2026-01-01" })).toBe(true);
  });
});

const ROW = {
  kind: "purchase",
  happened_on: "2026-03-10",
  purity: "22K",
  weight_g: 11.664,
  rate_per_tola_pkr: 358500,
  amount_paid_pkr: 358500,
  making_charges_pkr: 0,
  other_charges_pkr: 0,
  counterparty: "Lahore",
  notes: null,
  updated_at: "2026-03-10T10:00:00Z",
};

function audit(over: Partial<AuditRow>): AuditRow {
  return {
    id: 1,
    transaction_id: "t1",
    action: "update",
    old_row: ROW,
    new_row: ROW,
    changed_at: "2026-03-11T10:00:00Z",
    ...over,
  };
}

describe("auditChanges", () => {
  it("names each field an edit changed, before and after, in the form's order", () => {
    const row = audit({
      new_row: {
        ...ROW,
        weight_g: 12,
        counterparty: "Lahore ",
        notes: "Re-weighed",
        purity: "24K",
      },
    });
    expect(auditChanges(row)).toEqual([
      { field: "purity", from: "22K", to: "24K" },
      { field: "weight_g", from: 11.664, to: 12 },
      { field: "notes", from: null, to: "Re-weighed" },
    ]);
  });

  it("does not call a figure written differently a change", () => {
    const row = audit({ new_row: { ...ROW, weight_g: "11.6640", amount_paid_pkr: "358500.00" } });
    expect(auditChanges(row)).toEqual([]);
  });

  it("has nothing to list for an entry added or removed", () => {
    expect(auditChanges(audit({ action: "insert", old_row: null }))).toEqual([]);
    expect(auditChanges(audit({ action: "delete", new_row: null }))).toEqual([]);
  });
});

describe("auditSubject", () => {
  it("names a deleted entry from the audit's own copy of it", () => {
    expect(auditSubject(audit({ action: "delete", new_row: null }))).toEqual({
      kind: "purchase",
      happenedOn: "2026-03-10",
      purity: "22K",
      weightG: 11.664,
    });
  });

  it("names an edited entry as it now stands", () => {
    const row = audit({ new_row: { ...ROW, kind: "sale", weight_g: "5.000" } });
    expect(auditSubject(row)).toMatchObject({ kind: "sale", weightG: 5 });
  });
});

describe("auditTrail", () => {
  it("is newest first and leaves out a save that changed nothing anybody sees", () => {
    const trail = auditTrail([
      audit({ id: 1, action: "insert", old_row: null, changed_at: "2026-03-10T10:00:00Z" }),
      audit({ id: 2, changed_at: "2026-03-11T10:00:00Z", new_row: { ...ROW, updated_at: "x" } }),
      audit({ id: 3, changed_at: "2026-03-12T10:00:00Z", new_row: { ...ROW, weight_g: 12 } }),
      audit({ id: 4, action: "delete", new_row: null, changed_at: "2026-03-12T10:00:00Z" }),
    ]);
    expect(trail.map((r) => r.id)).toEqual([4, 3, 1]);
  });
});
