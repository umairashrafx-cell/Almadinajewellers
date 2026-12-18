import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { readUsage } from "./portfolio-usage";

describe("readUsage", () => {
  it("reads the function's row, numbers as PostgREST sends them", () => {
    expect(
      readUsage({
        portfolios: 4,
        active_portfolios: 3,
        entries: "17",
        entries_30d: 6,
        total_grams: "123.456",
        purities: { "22K": 11, "24K": 4, "18K": 1, "21K": 1 },
      }),
    ).toEqual({
      portfolios: 4,
      active: 3,
      entries: 17,
      recentEntries: 6,
      heldGrams: 123.456,
      purities: [
        { purity: "24K", entries: 4 },
        { purity: "22K", entries: 11 },
        { purity: "21K", entries: 1 },
        { purity: "18K", entries: 1 },
      ],
    });
  });

  it("reads an empty feature as zeros and no purities", () => {
    expect(
      readUsage({
        portfolios: 0,
        active_portfolios: 0,
        entries: 0,
        entries_30d: 0,
        total_grams: 0,
        purities: {},
      }),
    ).toEqual({
      portfolios: 0,
      active: 0,
      entries: 0,
      recentEntries: 0,
      heldGrams: 0,
      purities: [],
    });
  });

  it("does not turn an unreadable figure into a zero", () => {
    const row = {
      portfolios: 1,
      active_portfolios: 1,
      entries: 2,
      entries_30d: 2,
      total_grams: 5,
      purities: {},
    };
    expect(readUsage({ ...row, entries: "many" })).toBeNull();
    expect(readUsage({ ...row, total_grams: null })).toBeNull();
    expect(readUsage({ ...row, portfolios: -1 })).toBeNull();
    expect(readUsage(null)).toBeNull();
    expect(readUsage("4")).toBeNull();
  });

  it("keeps a purity it cannot place on the scale, last", () => {
    expect(
      readUsage({
        portfolios: 1,
        active_portfolios: 1,
        entries: 2,
        entries_30d: 0,
        total_grams: 1,
        purities: { other: 1, "22K": 1 },
      })?.purities.map((row) => row.purity),
    ).toEqual(["22K", "other"]);
  });
});
