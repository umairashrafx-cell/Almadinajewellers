import { describe, expect, it } from "vitest";

import {
  CUSTOMER_EMAIL_DOMAIN,
  GOLD_PURITIES,
  LEDGER_KINDS,
  PIECE_CATEGORIES,
  PIN_LENGTH,
  SILVER_PURITIES,
  accountHeadline,
  accountParts,
  balanceOf,
  balanceOfMetal,
  bookRowText,
  customerEmail,
  directionOf,
  entrySign,
  formatGoldWeight,
  formatGramsAndTola,
  formatLedgerGrams,
  formatLedgerPKR,
  formatTola,
  goldBalanceOf,
  goldStandingOf,
  gramsToTola,
  isGoldKind,
  isLedgerKind,
  isMetalKind,
  isSilverKind,
  isValidPin,
  ledgerSubjectOf,
  ledgerTotals,
  metalOf,
  metalStandingOf,
  normaliseCustomerPhone,
  puritiesFor,
  silverBalanceOf,
  silverStandingOf,
  standingOf,
  statementWhat,
  toMilligrams,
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

/**
 * One entry of each MONEY kind, with the sign the database stores.
 *
 * The four metal kinds are not here because they carry no money -- their
 * amount is zero and their sign says nothing. What the database does with
 * their WEIGHT is pinned by SIGNED_WEIGHT_IN_POSTGRES below.
 *
 * Note `purchase`, which is NEGATIVE. It means the shop bought from the
 * customer, so it is a credit; it used to mean the opposite, and the
 * silver-and-sale migration refuses to run against a ledger still holding a
 * row of the old meaning. `sale` is the kind that carries the old direction.
 */
const SIGNED_IN_POSTGRES: ReadonlyArray<{ kind: LedgerKind; amount: string; signed: string }> = [
  /* Read back the same way, on the same day. */
  { kind: "sale", amount: "125000.00", signed: "125000.00" },
  { kind: "charge", amount: "4500.00", signed: "4500.00" },
  { kind: "deduction", amount: "2000.00", signed: "2000.00" },
  { kind: "payout", amount: "30000.00", signed: "30000.00" },
  { kind: "purchase", amount: "100000.00", signed: "-100000.00" },
  { kind: "payment", amount: "50000.00", signed: "-50000.00" },
  { kind: "discount", amount: "1500.00", signed: "-1500.00" },
];

/**
 * What the database stores in signed_weight_g and signed_silver_g, kind by
 * kind.
 *
 * Read back from the live database on 2026-12-04, by inserting one row of
 * every kind into a temporary copy of customer_transactions and selecting the
 * generated columns out again. Strings, because that is how a numeric arrives
 * through PostgREST, and the rounding is the column’s rather than
 * JavaScript’s: 23.3285 g went in and 23.329 came back.
 *
 * TWO THINGS THIS FIXTURE IS FOR.
 *
 * The seven money kinds are the first. A weight on a sale or a payment is
 * description -- the shop already settled that metal in rupees -- so the
 * database stores zero against it, and if that ever changes the ledger starts
 * counting the same gold twice and this fails.
 *
 * The two metals never meeting is the second. A gold kind leaves the silver
 * column at zero and a silver kind leaves the gold column at zero, so the two
 * totals can never be added together by accident, in SQL or anywhere else.
 */
const SIGNED_WEIGHT_IN_POSTGRES: ReadonlyArray<{
  kind: LedgerKind;
  weight: string;
  gold: string;
  silver: string;
}> = [
  { kind: "gold_in", weight: "23.329", gold: "23.329", silver: "0.000" },
  { kind: "gold_out", weight: "11.664", gold: "-11.664", silver: "0.000" },
  { kind: "silver_in", weight: "116.640", gold: "0.000", silver: "116.640" },
  { kind: "silver_out", weight: "58.320", gold: "0.000", silver: "-58.320" },
  { kind: "sale", weight: "23.328", gold: "0.000", silver: "0.000" },
  { kind: "purchase", weight: "11.664", gold: "0.000", silver: "0.000" },
  { kind: "charge", weight: "5.500", gold: "0.000", silver: "0.000" },
  { kind: "deduction", weight: "2.000", gold: "0.000", silver: "0.000" },
  { kind: "payment", weight: "11.664", gold: "0.000", silver: "0.000" },
  { kind: "payout", weight: "3.000", gold: "0.000", silver: "0.000" },
  { kind: "discount", weight: "5.500", gold: "0.000", silver: "0.000" },
];

function entry(signed: number | string): Pick<LedgerEntry, "signed_amount_pkr"> {
  return { signed_amount_pkr: signed };
}

describe("the kinds", () => {
  it("knows the eleven the schema allows and nothing else", () => {
    expect([...LEDGER_KINDS]).toEqual([
      "sale",
      "purchase",
      "charge",
      "deduction",
      "payment",
      "payout",
      "discount",
      "gold_in",
      "gold_out",
      "silver_in",
      "silver_out",
    ]);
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

  it("covers every money kind in that fixture, so a new one cannot slip past", () => {
    const money = LEDGER_KINDS.filter((kind) => !isMetalKind(kind));
    expect(SIGNED_IN_POSTGRES.map((r) => r.kind).sort()).toEqual([...money].sort());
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
    /* 125,000 sold, 4,500 of making, 2,000 of kaat and 30,000 handed over,
       against 100,000 of old gold bought in, 50,000 received and 1,500 let
       go: 161,500 - 151,500. */
    const ledger = SIGNED_IN_POSTGRES.map((r) => entry(r.signed));
    expect(balanceOf(ledger)).toBe(10000);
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
    /* 125,000 sold + 4,500 charged + 2,000 kaat + 30,000 paid out against
       100,000 bought + 50,000 received + 1,500 let go. */
    expect(ledgerTotals(rows)).toEqual({ owedAdded: 161500, owedCleared: 151500 });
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

// ---------------------------------------------------------------------------
// Gold
// ---------------------------------------------------------------------------

/**
 * The gold half of the ledger.
 *
 * The rule these are really protecting is the one in the migration: a weight
 * on a purchase or a payment DESCRIBES the piece and must never reach the gold
 * balance, because that gold was bought and paid for in rupees. Getting this
 * wrong means telling a customer the shop holds metal it already owns.
 */

function goldEntry(
  kind: LedgerKind,
  weightG: number | null,
  signedWeightG: number | string | null,
): Pick<LedgerEntry, "kind" | "weight_g" | "signed_weight_g"> {
  return { kind, weight_g: weightG, signed_weight_g: signedWeightG };
}

describe("toMilligrams", () => {
  it("reads grams as whole milligrams", () => {
    expect(toMilligrams(11.664)).toBe(11664);
    expect(toMilligrams("11.664")).toBe(11664);
  });

  it("refuses what is not a weight, blank strings included", () => {
    expect(toMilligrams(null)).toBeNull();
    expect(toMilligrams("")).toBeNull();
    expect(toMilligrams("   ")).toBeNull();
    expect(toMilligrams("gold")).toBeNull();
    expect(toMilligrams(Number.NaN)).toBeNull();
  });
});

describe("goldBalanceOf", () => {
  it("adds what came in and takes off what went back", () => {
    expect(
      goldBalanceOf([goldEntry("gold_in", 23.328, 23.328), goldEntry("gold_out", 11.664, -11.664)]),
    ).toBeCloseTo(11.664, 6);
  });

  it("does NOT count a weight recorded on a purchase or a payment", () => {
    /* The whole point. The shop bought this gold and credited rupees for it;
     * counting the weight too would say it holds what it owns. */
    const described = goldBalanceOf([
      goldEntry("payment", 11.664, 0),
      goldEntry("purchase", 23.328, 0),
      goldEntry("charge", 5, 0),
      goldEntry("discount", 5, 0),
    ]);
    expect(described).toBe(0);
  });

  it("treats a money-only entry as no gold rather than as broken", () => {
    expect(goldBalanceOf([goldEntry("payment", null, null)])).toBe(0);
    // An entry filed before these columns existed looks exactly like this.
    expect(goldBalanceOf([{ kind: "purchase" } as unknown as LedgerEntry])).toBe(0);
  });

  it("refuses a weight it cannot read rather than dropping it", () => {
    expect(goldBalanceOf([goldEntry("gold_in", 10, "heavy")])).toBeNaN();
  });

  it("adds in milligrams, so a long book does not drift", () => {
    const tenth = Array.from({ length: 30 }, () => goldEntry("gold_in", 0.1, 0.1));
    expect(goldBalanceOf(tenth)).toBe(3);
  });

  it("is zero for an empty book", () => {
    expect(goldBalanceOf([])).toBe(0);
  });
});

describe("the metal kinds", () => {
  it("names exactly the four that move metal, and which metal each moves", () => {
    expect(LEDGER_KINDS.filter(isMetalKind)).toEqual([
      "gold_in",
      "gold_out",
      "silver_in",
      "silver_out",
    ]);
    expect(LEDGER_KINDS.filter(isGoldKind)).toEqual(["gold_in", "gold_out"]);
    expect(LEDGER_KINDS.filter(isSilverKind)).toEqual(["silver_in", "silver_out"]);
    expect(metalOf("silver_in")).toBe("silver");
    expect(metalOf("gold_out")).toBe("gold");
    expect(metalOf("sale")).toBeNull();
  });

  it("points metal the shop holds the same way as money the shop holds", () => {
    // Both mean "the shop owes the customer", so a screen can colour by sign.
    expect(directionOf("gold_in")).toBe(-1);
    expect(directionOf("silver_in")).toBe(-1);
    expect(directionOf("payment")).toBe(-1);
    expect(directionOf("gold_out")).toBe(1);
    expect(directionOf("silver_out")).toBe(1);
  });

  it("keeps the money totals out of the metal kinds", () => {
    const totals = ledgerTotals([
      { kind: "gold_in", amount_pkr: 0 },
      { kind: "gold_out", amount_pkr: 0 },
      { kind: "silver_in", amount_pkr: 0 },
      { kind: "silver_out", amount_pkr: 0 },
      { kind: "sale", amount_pkr: 1000 },
      { kind: "payment", amount_pkr: 400 },
    ]);
    expect(totals).toEqual({ owedAdded: 1000, owedCleared: 400 });
  });

  it("offers karat for gold and fineness for silver", () => {
    expect(puritiesFor("gold_in")).toBe(GOLD_PURITIES);
    expect(puritiesFor("silver_in")).toBe(SILVER_PURITIES);
    // A money entry at this counter is almost always gold, so it gets karat.
    expect(puritiesFor("sale")).toBe(GOLD_PURITIES);
    expect(SILVER_PURITIES).not.toContain("22K");
  });

  it("keeps the two totals apart on one book", () => {
    const book = [
      { signed_weight_g: "23.328", signed_silver_g: "0.000" },
      { signed_weight_g: "0.000", signed_silver_g: "116.640" },
      { signed_weight_g: "-11.664", signed_silver_g: "0.000" },
    ];
    expect(goldBalanceOf(book)).toBeCloseTo(11.664, 3);
    expect(silverBalanceOf(book)).toBeCloseTo(116.64, 3);
    expect(balanceOfMetal(book, "gold")).toBe(goldBalanceOf(book));
    expect(balanceOfMetal(book, "silver")).toBe(silverBalanceOf(book));
  });

  it("has Repair in the list the shop picks a shape from", () => {
    // The owner asked for it here rather than as a kind of its own: a repair
    // is a shape of job, and its money side is already a charge.
    expect([...PIECE_CATEGORIES]).toContain("Repair");
  });
});

describe("weights on screen", () => {
  it("leads with tola, which is what the counter says", () => {
    expect(formatGoldWeight(11.664)).toBe("1.000 tola \u00b7 11.664 g");
    expect(formatTola(11.664)).toBe("1.000 tola");
  });

  it("uses the sheet's tola, not a rounder one", () => {
    // 11.664, per counter-calc.ts. A figure that disagrees with the shop's
    // own sheet is a figure nobody trusts.
    expect(gramsToTola(11.664)).toBe(1);
  });

  it("prints a dash rather than NaN for a book it could not add", () => {
    expect(formatGoldWeight(Number.NaN)).toBe("\u2014");
    expect(formatTola(Number.NaN)).toBe("\u2014");
  });

  it("drops the sign, because the words carry the direction", () => {
    expect(formatTola(-11.664)).toBe("1.000 tola");
  });
});

describe("entrySign", () => {
  it("signs money by what it does to the balance", () => {
    expect(entrySign({ kind: "sale" })).toBe("+");
    expect(entrySign({ kind: "charge" })).toBe("+");
    expect(entrySign({ kind: "deduction" })).toBe("+");
    expect(entrySign({ kind: "payout" })).toBe("+");
    // The shop buying is a credit, so it reads as a minus on the statement.
    expect(entrySign({ kind: "purchase" })).toBe("-");
    expect(entrySign({ kind: "payment" })).toBe("-");
    expect(entrySign({ kind: "discount" })).toBe("-");
  });

  it("signs metal from the customer's side, which is the other way round", () => {
    /*
     * Gold in lowers what the shop is owed in rupees and raises the metal it
     * is holding for the customer. On their own statement that is a plus: one
     * more tola of theirs is at the shop. Signing it by the money direction
     * would print a minus against gold arriving, which is the opposite of
     * what happened.
     */
    expect(entrySign({ kind: "gold_in" })).toBe("+");
    expect(entrySign({ kind: "gold_out" })).toBe("-");
    expect(entrySign({ kind: "silver_in" })).toBe("+");
    expect(entrySign({ kind: "silver_out" })).toBe("-");
  });

  it("has an answer for every kind the schema allows", () => {
    for (const kind of LEDGER_KINDS) {
      expect(["+", "-"]).toContain(entrySign({ kind }));
    }
  });
});

describe("the weight the database stores", () => {
  it("adds up the stored gold signs the way goldBalanceOf does", () => {
    /* 23.329 in, 11.664 out, and nine other kinds carrying a weight that must
     * count for nothing against gold. */
    const total = goldBalanceOf(
      SIGNED_WEIGHT_IN_POSTGRES.map((row) => ({ signed_weight_g: row.gold })),
    );
    expect(total).toBeCloseTo(11.665, 3);
  });

  it("adds up the stored silver signs the same way", () => {
    const total = silverBalanceOf(
      SIGNED_WEIGHT_IN_POSTGRES.map((row) => ({ signed_silver_g: row.silver })),
    );
    expect(total).toBeCloseTo(58.32, 3);
  });

  it("stores nothing against a weight recorded on a money kind", () => {
    for (const row of SIGNED_WEIGHT_IN_POSTGRES.filter((r) => !isMetalKind(r.kind))) {
      expect(Number(row.gold), `${row.kind} moved the gold balance`).toBe(0);
      expect(Number(row.silver), `${row.kind} moved the silver balance`).toBe(0);
    }
  });

  it("keeps a metal kind's own weight in its own column, and only there", () => {
    for (const row of SIGNED_WEIGHT_IN_POSTGRES.filter((r) => isMetalKind(r.kind))) {
      const own = row.kind === "gold_in" || row.kind === "silver_in" ? 1 : -1;
      const gold = isGoldKind(row.kind);

      expect(Number(gold ? row.gold : row.silver)).toBe(own * Number(row.weight));
      /* The other metal's column, which is the whole reason there are two: a
         tola of chandi must never show up in a sona total. */
      expect(Number(gold ? row.silver : row.gold)).toBe(0);
      // And the sign a statement prints reads from the customer's side.
      expect(entrySign({ kind: row.kind })).toBe(own === 1 ? "+" : "-");
    }
  });

  it("covers every kind, so a new one cannot slip past", () => {
    expect(SIGNED_WEIGHT_IN_POSTGRES.map((r) => r.kind).sort()).toEqual([...LEDGER_KINDS].sort());
  });
});

describe("metalStandingOf", () => {
  it("calls a gram of silver nothing, where a tenth of a gram of gold counts", () => {
    /*
     * The thresholds differ because "near enough nothing" is a question about
     * value, not about weight. A tenth of a gram of gold is a few thousand
     * rupees; a gram of silver is small change, and a scale reading to the
     * milligram leaves dust like that on any ledger.
     */
    expect(metalStandingOf(0.2, "gold")).toBe("held");
    expect(metalStandingOf(0.2, "silver")).toBe("none");
    expect(silverStandingOf(0.9)).toBe("none");
    expect(silverStandingOf(1.5)).toBe("held");
    expect(silverStandingOf(-116.64)).toBe("over");
    expect(silverStandingOf(Number.NaN)).toBe("unknown");
  });
});

describe("goldStandingOf", () => {
  it("says who is holding what", () => {
    expect(goldStandingOf(11.664)).toBe("held");
    expect(goldStandingOf(-11.664)).toBe("over");
    expect(goldStandingOf(0)).toBe("none");
  });

  it("calls a tenth of a gram nothing, and no more than that", () => {
    /* Tighter than the rupee threshold on purpose: a gram of gold is about
     * thirty thousand rupees, so "near enough zero" has to be much smaller. */
    expect(goldStandingOf(0.05)).toBe("none");
    expect(goldStandingOf(0.2)).toBe("held");
  });

  it("does not claim to know an unreadable balance", () => {
    expect(goldStandingOf(Number.NaN)).toBe("unknown");
  });
});

describe("statementWhat", () => {
  /* The statement names each row by its note, cut to fit a narrow column. A
     note the form wrote on its own -- "Polish 2 g/tola · Rate …" -- would name
     a sale by its polish, so those rows are named by their piece instead. */
  const word = "Farokht";

  it("uses what a person typed", () => {
    expect(statementWhat({ description: "Wedding set", gold_category: "Set" }, word)).toBe(
      "Wedding set",
    );
  });

  it("names a row by its piece when the note is only the form's working", () => {
    for (const description of [
      "Polish 2 g/tola · Rate Rs 362,500/tola",
      "Kaat 20 rati/tola · Rate 24K Rs 401,000/tola",
      "Rate Rs 362,500/tola",
    ]) {
      expect(statementWhat({ description, gold_category: "Bangles" }, word)).toBe("Bangles");
      expect(statementWhat({ description, gold_category: null }, word)).toBe(word);
    }
  });

  it("falls back on the kind's word when there is no note", () => {
    expect(statementWhat({ description: null, gold_category: "Ring" }, word)).toBe(word);
  });

  it("keeps a typed note that only happens to mention a rate later on", () => {
    expect(
      statementWhat(
        { description: "Old bangles · Kaat 20 rati/tola", gold_category: "Bangles" },
        word,
      ),
    ).toBe("Old bangles · Kaat 20 rati/tola");
  });
});

describe("the customer's book in grams", () => {
  it("writes a weight in grams alone, and grams first when the tola is beside it", () => {
    expect(formatLedgerGrams(121.66)).toBe("121.660 g");
    expect(formatLedgerGrams(-2)).toBe("2.000 g");
    expect(formatGramsAndTola(11.664)).toBe("11.664 g \u00b7 1.000 tola");
    expect(formatLedgerGrams(Number.NaN)).toBe("\u2014");
    expect(formatGramsAndTola(Number.NaN)).toBe("\u2014");
  });
});

describe("accountHeadline", () => {
  const gold = (grams: number) => [
    { metal: "gold" as const, grams },
    { metal: "silver" as const, grams: 0 },
  ];

  it("leads with the gold when the rupees are square and the shop holds gold", () => {
    expect(accountHeadline(0, gold(121.66))).toEqual({
      lead: "metal",
      metals: [{ metal: "gold", grams: 121.66, standing: "held" }],
    });
  });

  it("keeps the money in front whenever any is owed, either way", () => {
    expect(accountHeadline(25000, gold(121.66))).toEqual({ lead: "money" });
    expect(accountHeadline(-25000, gold(121.66))).toEqual({ lead: "money" });
  });

  it("treats rounding dust on the rupees as square", () => {
    expect(accountHeadline(0.3, gold(5)).lead).toBe("metal");
  });

  it("stays on the money when there is no metal worth naming", () => {
    // 0.05 g of gold is under gold's tenth-of-a-gram line.
    expect(accountHeadline(0, gold(0.05))).toEqual({ lead: "money" });
    expect(accountHeadline(0, [])).toEqual({ lead: "money" });
  });

  it("names both metals, gold first, and metal the customer owes back too", () => {
    expect(
      accountHeadline(0, [
        { metal: "gold", grams: -3 },
        { metal: "silver", grams: 50 },
      ]),
    ).toEqual({
      lead: "metal",
      metals: [
        { metal: "gold", grams: -3, standing: "over" },
        { metal: "silver", grams: 50, standing: "held" },
      ],
    });
  });

  it("stays on the money when the balance cannot be read", () => {
    expect(accountHeadline(Number.NaN, gold(10))).toEqual({ lead: "money" });
  });
});

describe("bookRowText", () => {
  const words = {
    kind: "Farokht",
    day: "12 Sep 2026",
    piece: (value: string) => value,
    weight: (grams: number) => `${grams.toFixed(3)} g`,
  };
  const entry = {
    kind: "sale" as const,
    description: null as string | null,
    gold_category: "Bangles" as string | null,
    purity: "22K" as string | null,
    weight_g: 2 as number | null,
  };

  it("leads with the piece and puts a form-written note underneath", () => {
    expect(
      bookRowText({ ...entry, description: "Polish 2 g/tola \u00b7 Rate Rs 362,500/tola" }, words),
    ).toEqual({
      title: "Bangles",
      detail: "12 Sep 2026 \u00b7 Farokht \u00b7 22K \u00b7 2.000 g",
      note: "Polish 2 g/tola \u00b7 Rate Rs 362,500/tola",
    });
  });

  it("moves an old bare rate note under the piece without rewriting it", () => {
    const row = bookRowText(
      {
        kind: "gold_in",
        description: "Rate 513000",
        gold_category: "Pathoor",
        purity: "23.65K",
        weight_g: 10,
      },
      { ...words, kind: "Sona jama" },
    );
    expect(row.title).toBe("Pathoor");
    // The weight is the row's figure on a metal entry, so it is not repeated.
    expect(row.detail).toBe("12 Sep 2026 \u00b7 Sona jama \u00b7 23.65K");
    expect(row.note).toBe("Rate 513000");
  });

  it("keeps a note the counter typed as the title", () => {
    const row = bookRowText({ ...entry, description: "Shaadi ka set" }, words);
    expect(row.title).toBe("Shaadi ka set");
    expect(row.detail).toBe("12 Sep 2026 \u00b7 Farokht \u00b7 Bangles \u00b7 22K \u00b7 2.000 g");
    expect(row.note).toBeNull();
  });

  it("names the kind once when there is nothing else to call the row", () => {
    const row = bookRowText(
      { kind: "payment", description: null, gold_category: null, purity: null, weight_g: null },
      { ...words, kind: "Wasooli" },
    );
    expect(row).toEqual({ title: "Wasooli", detail: "12 Sep 2026", note: null });
  });
});

describe("ledgerSubjectOf", () => {
  it("gives every kind a picture, and a metal kind its own metal", () => {
    for (const kind of LEDGER_KINDS) {
      const subject = ledgerSubjectOf(kind);
      if (isGoldKind(kind)) expect(subject).toBe("gold");
      else if (isSilverKind(kind)) expect(subject).toBe("silver");
      else expect(["piece", "cash"]).toContain(subject);
    }
  });

  it("shows cash for money changing hands and a piece for what the counter made or bought", () => {
    expect(ledgerSubjectOf("payment")).toBe("cash");
    expect(ledgerSubjectOf("payout")).toBe("cash");
    expect(ledgerSubjectOf("sale")).toBe("piece");
    expect(ledgerSubjectOf("purchase")).toBe("piece");
  });
});

describe("accountParts", () => {
  it("always gives the same three parts, money first when money leads", () => {
    expect(accountParts({ lead: "money" })).toEqual(["money", "gold", "silver"]);
  });

  it("puts the held metal first when the rupees are square", () => {
    const silverOnly = accountHeadline(0, [
      { metal: "gold", grams: 0 },
      { metal: "silver", grams: 250 },
    ]);
    expect(accountParts(silverOnly)).toEqual(["silver", "gold", "money"]);

    const both = accountHeadline(0, [
      { metal: "gold", grams: 121.66 },
      { metal: "silver", grams: 250 },
    ]);
    expect(accountParts(both)).toEqual(["gold", "silver", "money"]);
  });
});
