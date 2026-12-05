import { describe, expect, it } from "vitest";

import { ledgerDay } from "@/lib/pkt";
import { ledgerDayUrdu } from "@/lib/strings/ledger";

/** A customer's book runs across years, so every day in it carries its year. */
describe("ledgerDay", () => {
  it("writes the day with its year", () => {
    expect(ledgerDay("2026-09-12")).toBe("12 Sep 2026");
    expect(ledgerDay("2025-09-12")).toBe("12 Sep 2025");
    expect(ledgerDay("2027-02-28")).toBe("28 Feb 2027");
  });

  it("is empty for anything that is not a day", () => {
    expect(ledgerDay("")).toBe("");
    expect(ledgerDay("12/09/2026")).toBe("");
  });
});

describe("ledgerDayUrdu", () => {
  it("carries the year, in Western digits", () => {
    const day = ledgerDayUrdu("2026-09-12");
    expect(day).toContain("2026");
    expect(day).toContain("12");
    expect(ledgerDayUrdu("2025-09-12")).not.toBe(day);
  });

  it("is empty for anything that is not a day", () => {
    expect(ledgerDayUrdu("nope")).toBe("");
  });
});
