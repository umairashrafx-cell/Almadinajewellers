import { describe, expect, it } from "vitest";

import {
  CUSTOMER_EMAIL_DOMAIN,
  LEDGER_KINDS,
  PIN_LENGTH,
  balanceOf,
  customerEmail,
  directionOf,
  formatLedgerPKR,
  isLedgerKind,
  isValidPin,
  ledgerTotals,
  normaliseCustomerPhone,
  standingOf,
  toPaisa,
  type LedgerEntry,
  type LedgerKind,
} from "./customers";
import { PHONE } from "./phone";

/**
 * The money arithmetic, and the one invariant that holds the feature together.
 *
 * The signs are NOT computed in TypeScript in production — signed_amount_pkr is
 * a generated column and the database works it out. What is tested here is that
 * the TypeScript copy of the rule, which the admin form uses to tell the person
 * at the counter which way an entry will move the balance, agrees with the
 * stored signs. SIGNED_IN_POSTGRES below was read back out of the live database
 * after inserting one entry of each kind, so a change to either side that makes
 * them disagree fails here rather than at a counter.
 */

/** One entry of each kind, with the sign PostgreSQL actually stored for it. */
const SIGNED_IN_POSTGRES: ReadonlyArray<{ kind: LedgerKind; amount: string; signed: string }> = [
  { kind: "purchase", amount: "125000.00", signed: "125000.00" },
  { kind: "charge", amount: "4500.00", signed: "4500.00" },
  { kind: "payment", amount: "50000.00", signed: "-50000.00" },
  { kind: "discount", amount: "1500.00", signed: "-1500.00" },
];

function entry(signed: number | string): Pick<LedgerEntry, "signed_amount_pkr"> {
  return { signed_amount_pkr: signed };
}

describe("the kinds", () => {
  it("knows the four the schema allows and nothing else", () => {
    expect([...LEDGER_KINDS]).toEqual(["purchase", "charge", "payment", "discount"]);
    expect(isLedgerKind("purchase")).toBe(true);
    expect(isLedgerKind("adjustment")).toBe(false);
    expect(isLedgerKind("")).toBe(false);
    expect(isLedgerKind(undefined)).toBe(false);
  });

  it("agrees with the sign PostgreSQL stored for every kind", () => {
    for (const row of SIGNED_IN_POSTGRES) {
      const stored = Number(row.signed);
      const expected = directionOf(row.kind) * Number(row.amount);
      expect(expected, `${row.kind} moves the balance the wrong way`).toBe(stored);
    }
  });

  it("covers every kind in that fixture, so a new kind cannot slip past", () => {
    expect(SIGNED_IN_POSTGRES.map((r) => r.kind).sort()).toEqual([...LEDGER_KINDS].sort());
  });
});

describe("toPaisa", () => {
  it("reads a number or the string a precision-preserving client sends", () => {
    expect(toPaisa(1500)).toBe(150000);
    expect(toPaisa("1500.50")).toBe(150050);
    expect(toPaisa(" 1500.50 ")).toBe(150050);
    expect(toPaisa(-250.25)).toBe(-25025);
    expect(toPaisa(0)).toBe(0);
  });

  it("lands on the exact paisa despite binary floating point", () => {
    /*
     * 0.07 * 100 is 7.000000000000001 in a double and 29.99 * 100 is
     * 2998.9999999999995. Truncating either is a paisa out per entry, which
     * over a year of a credit account is a figure a customer would query.
     *
     * Only two decimal places are tested because that is all that can arrive:
     * the column is numeric(12,2). A third decimal would be ambiguous here
     * rather than wrong — 8.165 is held as 8.16499… and rounds to 816 — and
     * the schema is what guarantees the question never comes up.
     */
    expect(toPaisa(0.07)).toBe(7);
    expect(toPaisa(29.99)).toBe(2999);
    expect(toPaisa("29.99")).toBe(2999);
    expect(toPaisa(1.15)).toBe(115);
  });

  it("refuses anything that is not an amount instead of guessing zero", () => {
    // Number("") and Number("   ") are both 0, which would be a silent
    // zero-rupee entry in a balance that still looked right.
    expect(toPaisa("")).toBe(null);
    expect(toPaisa("   ")).toBe(null);
    expect(toPaisa("abc")).toBe(null);
    expect(toPaisa(Number.NaN)).toBe(null);
    expect(toPaisa(Number.POSITIVE_INFINITY)).toBe(null);
  });
});

describe("balanceOf", () => {
  it("is zero for a customer with no history", () => {
    expect(balanceOf([])).toBe(0);
  });

  it("adds what is owed and subtracts what was paid", () => {
    // 125,000 bought, 4,500 of making, 50,000 paid, 1,500 let go.
    const ledger = SIGNED_IN_POSTGRES.map((r) => entry(r.signed));
    expect(balanceOf(ledger)).toBe(78000);
  });

  it("goes negative when the shop is holding the customer's money", () => {
    expect(balanceOf([entry("20000.00"), entry("-50000.00")])).toBe(-30000);
  });

  it("does not drift over a long ledger of paisa amounts", () => {
    /*
     * The reason the sum is done in integers. Three hundred entries of 0.10
     * added as rupees lands just short of 30 in a double; a real book has
     * years of odd figures in it and the error compounds silently.
     */
    const many = Array.from({ length: 300 }, () => entry("0.10"));
    expect(balanceOf(many)).toBe(30);

    const mixed = [entry("0.07"), entry("0.07"), entry("0.07"), entry("-0.21")];
    expect(balanceOf(mixed)).toBe(0);
  });

  it("holds exactly at the largest entry the schema permits", () => {
    expect(balanceOf([entry("100000000.00"), entry("-99999999.99")])).toBe(0.01);
  });

  it("reports NaN rather than quietly leaving a purchase out of the total", () => {
    const broken = [entry("125000.00"), entry("not a number"), entry("-50000.00")];
    expect(Number.isNaN(balanceOf(broken))).toBe(true);
  });
});

describe("ledgerTotals", () => {
  it("splits the book into what was taken and what was given", () => {
    const rows = SIGNED_IN_POSTGRES.map((r) => ({ kind: r.kind, amount_pkr: r.amount }));
    expect(ledgerTotals(rows)).toEqual({ owedAdded: 129500, owedCleared: 51500 });
  });

  it("is two zeros for an empty book", () => {
    expect(ledgerTotals([])).toEqual({ owedAdded: 0, owedCleared: 0 });
  });

  it("refuses to report halves of a book it could not read", () => {
    const totals = ledgerTotals([
      { kind: "purchase", amount_pkr: "1000.00" },
      { kind: "payment", amount_pkr: "oops" },
    ]);
    expect(Number.isNaN(totals.owedAdded)).toBe(true);
    expect(Number.isNaN(totals.owedCleared)).toBe(true);
  });
});

describe("formatLedgerPKR", () => {
  it("groups thousands the way every price on the site does", () => {
    expect(formatLedgerPKR(78000)).toBe("Rs. 78,000");
    expect(formatLedgerPKR(1250000)).toBe("Rs. 1,250,000");
    expect(formatLedgerPKR(0)).toBe("Rs. 0");
  });

  it("prints paisa only when there are paisa", () => {
    expect(formatLedgerPKR(1500.5)).toBe("Rs. 1,500.50");
    expect(formatLedgerPKR(0.01)).toBe("Rs. 0.01");
    expect(formatLedgerPKR(1500)).toBe("Rs. 1,500");
  });

  it("never prints a minus sign — the standing says which way it goes", () => {
    expect(formatLedgerPKR(-30000)).toBe("Rs. 30,000");
  });

  it("prints a dash for a figure it cannot stand behind", () => {
    expect(formatLedgerPKR(Number.NaN)).toBe("—");
    expect(formatLedgerPKR(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("standingOf", () => {
  it("names which way a balance goes", () => {
    expect(standingOf(78000)).toBe("owes");
    expect(standingOf(-30000)).toBe("credit");
    expect(standingOf(0)).toBe("clear");
  });

  it("treats a rounding remainder as clear rather than as a debt", () => {
    expect(standingOf(0.01)).toBe("clear");
    expect(standingOf(-0.4)).toBe("clear");
    expect(standingOf(0.5)).toBe("owes");
  });

  it("says so when the total could not be worked out", () => {
    expect(standingOf(Number.NaN)).toBe("unknown");
  });
});

describe("the PIN", () => {
  it("is six digits, which is Auth's minimum password length", () => {
    expect(PIN_LENGTH).toBe(6);
    expect(isValidPin("482913")).toBe(true);
  });

  it("refuses anything shorter, longer or not a number", () => {
    expect(isValidPin("4829")).toBe(false);
    expect(isValidPin("4829134")).toBe(false);
    expect(isValidPin("48291a")).toBe(false);
    expect(isValidPin("")).toBe(false);
    expect(isValidPin(" 482913 ")).toBe(false);
  });
});

describe("normaliseCustomerPhone", () => {
  it("turns every shape a customer types into the one the ledger stores", () => {
    const same = "923217759959";
    expect(normaliseCustomerPhone("03217759959")).toBe(same);
    expect(normaliseCustomerPhone("+923217759959")).toBe(same);
    expect(normaliseCustomerPhone("3217759959")).toBe(same);
    expect(normaliseCustomerPhone("0321 7759959")).toBe(same);
    expect(normaliseCustomerPhone("0321-7759959")).toBe(same);
    expect(normaliseCustomerPhone("  03217759959  ")).toBe(same);
  });

  it("normalises the shop's own landline shape too", () => {
    expect(normaliseCustomerPhone("0546502244")).toBe("92546502244");
  });

  it("refuses what the shop's own validator refuses", () => {
    expect(normaliseCustomerPhone("")).toBe(null);
    expect(normaliseCustomerPhone("hello")).toBe(null);
    expect(normaliseCustomerPhone("123")).toBe(null);
    expect(normaliseCustomerPhone("+1 555 0100")).toBe(null);
  });

  /*
   * The invariant that makes a phone number usable as a sign-in name: two
   * customers who type their number differently must not end up as two
   * accounts, and one number must never normalise into something the schema's
   * CHECK would reject — which would be an account nobody could be given.
   */
  it("produces something the database's CHECK accepts for every number PHONE takes", () => {
    const typed = [
      "03217759959",
      "+92 321 7759959",
      "3217759959",
      "0546502244",
      "+92546502244",
      "042 35761234",
    ];

    for (const value of typed) {
      expect(PHONE.test(value.trim()), `${value} should pass PHONE`).toBe(true);
      const normalised = normaliseCustomerPhone(value);
      expect(normalised, `${value} normalised to nothing`).not.toBe(null);
      expect(normalised).toMatch(/^92[0-9]{9,12}$/);
    }
  });
});

describe("customerEmail", () => {
  it("files a number under the shop's own mailbox-less subdomain", () => {
    expect(customerEmail("923217759959")).toBe(`923217759959@${CUSTOMER_EMAIL_DOMAIN}`);
  });

  it("gives one address per number, so two spellings are one account", () => {
    const first = normaliseCustomerPhone("03217759959");
    const second = normaliseCustomerPhone("+92 321 7759959");
    expect(first).not.toBe(null);
    expect(customerEmail(first as string)).toBe(customerEmail(second as string));
  });
});
