import { describe, expect, it } from "vitest";

import {
  OFFERED_KINDS,
  RETIRED_FROM_FORM,
  customerWhatsAppLink,
  entryRows,
  extraBoxesFor,
  hasMoney,
  netEffectOf,
  newPinMessage,
  welcomeMessage,
  type NewEntry,
} from "@/lib/customer-admin";
import {
  LEDGER_KINDS,
  LEDGER_KIND_INFO,
  directionOf,
  normaliseCustomerPhone,
} from "@/lib/customers";

/**
 * The message the shop hands a new customer, and the link that addresses it.
 *
 * Invented name, number and PIN throughout. Nothing real belongs in this repo.
 */

const CUSTOMER = { name: "Ayesha Test", phone: "923001112233", pin: "445566" };

describe("welcomeMessage", () => {
  const text = welcomeMessage(CUSTOMER);

  it("greets the customer by name", () => {
    expect(text).toContain("Assalam o Alaikum Ayesha Test,");
  });

  it("carries the two things they need to sign in", () => {
    expect(text).toContain("+923001112233");
    expect(text).toContain("445566");
  });

  it("says where to sign in, in both places there are", () => {
    expect(text).toContain(
      "https://play.google.com/store/apps/details?id=com.almadinajeweller.app",
    );
    expect(text).toContain("https://www.almadinajeweller.com/account");
  });

  it("tells them the PIN is theirs to change and theirs to keep", () => {
    // The PIN is in the message, so the message has to say this.
    expect(text).toContain("PIN kisi ko na batayein");
    expect(text).toContain("PIN badlein");
  });

  it("uses WhatsApp's own markup, never doubled asterisks", () => {
    expect(text).not.toContain("**");
    expect(text.split("```").length - 1).toBe(2);
  });
});

describe("newPinMessage", () => {
  const text = newPinMessage({ ...CUSTOMER, pin: "778899" });

  it("gives the new PIN and says the old one is dead", () => {
    expect(text).toContain("778899");
    expect(text).toContain("Purana PIN ab kaam nahi karega");
  });

  it("does not repeat the welcome at somebody who already has an account", () => {
    expect(text).not.toContain("khul gaya hai");
    expect(text.length).toBeLessThan(welcomeMessage(CUSTOMER).length);
  });
});

describe("customerWhatsAppLink", () => {
  it("addresses the customer, not the shop", () => {
    const link = customerWhatsAppLink(CUSTOMER.phone, "Salaam");
    // 92546502244 is the shop's own number; a welcome sent there reaches nobody.
    expect(link).toBe("https://wa.me/923001112233?text=Salaam");
    expect(link).not.toContain("92546502244");
  });

  it("escapes a message rather than letting it break the URL", () => {
    const link = customerWhatsAppLink(CUSTOMER.phone, welcomeMessage(CUSTOMER));
    expect(link).not.toContain("\n");
    expect(link).not.toContain(" ");
    expect(decodeURIComponent(link.split("?text=")[1] ?? "")).toBe(welcomeMessage(CUSTOMER));
  });

  it("takes the number in the shape the ledger stores, which is what the panel holds", () => {
    const stored = normaliseCustomerPhone("0300 1112233");
    expect(stored).toBe("923001112233");
    expect(customerWhatsAppLink(stored as string, "x")).toContain("wa.me/923001112233");
  });
});

/**
 * One filled-in form, and the rows it becomes.
 *
 * WHAT THIS FILE IS REALLY GUARDING. A box on the sale form and the same idea
 * on the purchase form point in OPPOSITE directions: cash on a sale reduces
 * what the customer owes, cash on a purchase reduces what the shop owes them.
 * File a purchase's cash as a `payment` and the balance comes out wrong with
 * nothing on any screen looking odd -- the figure is just quietly not the
 * figure. So every extra box is pinned to the kind it files, and the net
 * effect is pinned to an arithmetic worked out here by hand.
 *
 * Invented names and figures throughout. No real customer belongs in a repo.
 */

const BASE: NewEntry = {
  customerId: "11111111-2222-3333-4444-555555555555",
  kind: "sale",
  amountPkr: 100000,
  happenedOn: "2026-12-04",
  description: "22K bangles",
  goldCategory: "Bangles",
  purity: "22K",
  weightG: 23.328,
};

function kinds(entry: NewEntry): string[] {
  return entryRows(entry).map((row) => row.kind);
}

describe("entryRows", () => {
  it("files one row for a sale with nothing else on it", () => {
    const rows = entryRows(BASE);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "sale",
      amount_pkr: 100000,
      happened_on: "2026-12-04",
      description: "22K bangles",
      gold_category: "Bangles",
      purity: "22K",
      weight_g: 23.328,
    });
  });

  it("files a sale's banwai, discount and cash as three rows of their own", () => {
    const rows = entryRows({
      ...BASE,
      extras: { chargePkr: 2000, discountPkr: 5000, cashPkr: 20000 },
    });

    /* The work before the concession, so a statement reads the way the counter
       works it out: what it came to, then what came off. */
    expect(rows.map((r) => r.kind)).toEqual(["sale", "charge", "discount", "payment"]);
    expect(rows.map((r) => r.amount_pkr)).toEqual([100000, 2000, 5000, 20000]);
    expect(rows.map((r) => r.description)).toEqual([
      "22K bangles",
      "Banwai / marammat",
      "Riayat",
      "Cash",
    ]);
  });

  it("files a purchase's cash as a payout, the other half of the shop buying", () => {
    /*
     * On a purchase the shop owes the customer, so the cash it hands over
     * REDUCES that credit, which is the +1 direction -- the opposite of what
     * cash does on a sale.
     */
    const rows = entryRows({ ...BASE, kind: "purchase", extras: { cashPkr: 60000 } });

    expect(rows.map((r) => r.kind)).toEqual(["purchase", "payout"]);
    expect(rows.map((r) => r.description)).toEqual(["22K bangles", "Cash diya"]);
    expect(directionOf("purchase")).toBe(-1);
    expect(directionOf("payout")).toBe(1);
  });

  it("files no discount or banwai on a purchase, even if asked", () => {
    /* A purchase's concession is its kaat, which is taken off the weight before
       the rate and so is already in the amount. A rupee discount on top would
       take it twice; a `discount` row would even point the wrong way. */
    expect(
      kinds({ ...BASE, kind: "purchase", extras: { discountPkr: 5000, chargePkr: 3000 } }),
    ).toEqual(["purchase"]);
    expect(extraBoxesFor("purchase").map((box) => box.key)).toEqual(["cashPkr"]);
  });

  it("files a repair -- a banwai with no sale -- as one charge that carries the piece", () => {
    /* No zero-rupee sale is invented: the database refuses one, and it would
       read on a statement as a sale that never happened. */
    const rows = entryRows({
      ...BASE,
      amountPkr: 0,
      description: "",
      goldCategory: "Repair",
      extras: { chargePkr: 1500, cashPkr: 1500 },
    });

    expect(rows.map((r) => r.kind)).toEqual(["charge", "payment"]);
    expect(rows[0]).toMatchObject({
      amount_pkr: 1500,
      description: "Banwai / marammat",
      gold_category: "Repair",
      purity: "22K",
      weight_g: 23.328,
    });
  });

  it("leaves the piece off the extra rows", () => {
    /* The piece is described once, on the row that is about the piece.
       Repeating it would print the same weight three times down a statement
       and invite somebody to add the column up. */
    const rows = entryRows({
      ...BASE,
      extras: { chargePkr: 800, discountPkr: 5000, cashPkr: 20000 },
    });

    for (const row of rows.slice(1)) {
      expect(row.gold_category).toBeNull();
      expect(row.purity).toBeNull();
      expect(row.weight_g).toBeNull();
    }
  });

  it("ignores a box left blank, zeroed or typed backwards", () => {
    expect(
      kinds({
        ...BASE,
        extras: { discountPkr: null, cashPkr: 0, chargePkr: -500 },
      }),
    ).toEqual(["sale"]);

    expect(kinds({ ...BASE, extras: { cashPkr: Number.NaN } })).toEqual(["sale"]);
    expect(kinds({ ...BASE, extras: {} })).toEqual(["sale"]);
    expect(kinds(BASE)).toEqual(["sale"]);
  });

  it("ignores the extras on a kind that has no boxes", () => {
    // A payment or a metal movement is one fact. Extras handed to it are a
    // caller's mistake, not a second row to invent.
    for (const kind of ["charge", "payment", "gold_in", "silver_out"] as const) {
      expect(
        kinds({ ...BASE, kind, extras: { discountPkr: 5000, cashPkr: 1000, chargePkr: 500 } }),
      ).toEqual([kind]);
      expect(extraBoxesFor(kind)).toEqual([]);
    }
  });

  it("carries no money on a metal kind, and keeps the weight to a milligram", () => {
    const rows = entryRows({ ...BASE, kind: "silver_in", amountPkr: 9999, weightG: 116.6404 });
    expect(rows[0]?.amount_pkr).toBe(0);
    expect(rows[0]?.weight_g).toBe(116.64);
  });

  it("rounds money to the two decimals the column holds", () => {
    const rows = entryRows({ ...BASE, amountPkr: 1500.005, extras: { cashPkr: 999.994 } });
    expect(rows[0]?.amount_pkr).toBe(1500.01);
    expect(rows[1]?.amount_pkr).toBe(999.99);
  });

  it("drops a description that is only spaces, rather than storing them", () => {
    const rows = entryRows({ ...BASE, description: "   ", goldCategory: "", purity: " " });
    expect(rows[0]?.description).toBeNull();
    expect(rows[0]?.gold_category).toBeNull();
    expect(rows[0]?.purity).toBeNull();
  });

  it("files every row against the same customer and the same day", () => {
    const rows = entryRows({ ...BASE, extras: { chargePkr: 1, discountPkr: 2, cashPkr: 3 } });
    expect(new Set(rows.map((r) => r.customer_id)).size).toBe(1);
    expect(new Set(rows.map((r) => r.happened_on))).toEqual(new Set(["2026-12-04"]));
  });
});

describe("hasMoney", () => {
  it("takes an amount, or a banwai on a sale, and nothing else", () => {
    expect(hasMoney(BASE)).toBe(true);
    expect(hasMoney({ ...BASE, amountPkr: 0, extras: { chargePkr: 1500 } })).toBe(true);
    expect(hasMoney({ ...BASE, amountPkr: 0, extras: { cashPkr: 1500 } })).toBe(false);
    expect(hasMoney({ ...BASE, kind: "purchase", amountPkr: 0, extras: { chargePkr: 1500 } })).toBe(
      false,
    );
    expect(hasMoney({ ...BASE, amountPkr: Number.NaN })).toBe(false);
  });
});

describe("netEffectOf", () => {
  it("is the sale plus the banwai, less the discount and the cash", () => {
    // 100,000 + 2,000 - 5,000 - 20,000.
    expect(
      netEffectOf({ ...BASE, extras: { chargePkr: 2000, discountPkr: 5000, cashPkr: 20000 } }),
    ).toBe(77000);
  });

  it("is a credit on a purchase, trimmed by the cash paid out", () => {
    // -100,000 + 60,000: the shop still owes 40,000.
    expect(netEffectOf({ ...BASE, kind: "purchase", extras: { cashPkr: 60000 } })).toBe(-40000);
  });

  it("is the banwai alone on a repair", () => {
    expect(netEffectOf({ ...BASE, amountPkr: 0, extras: { chargePkr: 1500 } })).toBe(1500);
  });

  it("is zero on a metal kind, which moves no money at all", () => {
    expect(netEffectOf({ ...BASE, kind: "gold_in", amountPkr: 0 })).toBe(0);
  });

  it("lands on the exact paisa despite binary floating point", () => {
    /* Added as integers for the same reason the balance is: 0.1 + 0.2 is not
       0.3 in a double, and this figure is read out to a customer. */
    expect(netEffectOf({ ...BASE, amountPkr: 0.1, extras: { chargePkr: 0.2 } })).toBe(0.3);
  });

  it("says NaN rather than a figure it could not work out", () => {
    expect(netEffectOf({ ...BASE, amountPkr: Number.NaN })).toBeNaN();
  });
});

describe("extraBoxesFor", () => {
  it("names the kind each box will be filed as, so the form cannot guess", () => {
    expect(extraBoxesFor("sale")).toEqual([
      { key: "chargePkr", label: "Banwai / marammat (Rs)", files: "charge" },
      { key: "discountPkr", label: "Discount (Rs)", files: "discount" },
      { key: "cashPkr", label: "Cash received (Rs)", files: "payment" },
    ]);

    expect(extraBoxesFor("purchase")).toEqual([
      { key: "cashPkr", label: "Cash given (Rs)", files: "payout" },
    ]);
  });

  it("agrees with what entryRows actually files", () => {
    /* The one invariant worth a test of its own: the words under a box and the
       row it produces are decided in two places, and they must not drift. */
    for (const kind of ["sale", "purchase"] as const) {
      const boxes = extraBoxesFor(kind);
      const rows = entryRows({
        ...BASE,
        kind,
        extras: { chargePkr: 30, discountPkr: 10, cashPkr: 20 },
      });

      expect(rows.slice(1).map((row) => row.kind)).toEqual(boxes.map((box) => box.files));
    }
  });
});

describe("the kinds the form offers", () => {
  it("drops charge, deduction and discount from new entries", () => {
    expect(RETIRED_FROM_FORM).toEqual(["charge", "deduction", "discount"]);
    for (const kind of RETIRED_FROM_FORM) expect(OFFERED_KINDS).not.toContain(kind);
    expect(OFFERED_KINDS).toEqual([
      "sale",
      "purchase",
      "payment",
      "payout",
      "gold_in",
      "gold_out",
      "silver_in",
      "silver_out",
    ]);
  });

  it("keeps every retired kind readable: still a kind, still named, still signed", () => {
    /* Customers have history. A kind the form stopped offering must still be
       one the book, the statement, the card and the PDF can read. */
    for (const kind of RETIRED_FROM_FORM) {
      expect(LEDGER_KINDS).toContain(kind);
      expect(LEDGER_KIND_INFO[kind].label).toBeTruthy();
      expect(LEDGER_KIND_INFO[kind].urdu).toBeTruthy();
    }
    expect(directionOf("charge")).toBe(1);
    expect(directionOf("deduction")).toBe(1);
    expect(directionOf("discount")).toBe(-1);
  });
});

describe("a piece sold and left at the shop", () => {
  it("files the sale and a gold row for the same weight", () => {
    const rows = entryRows({ ...BASE, keepsMetal: true });

    expect(rows.map((r) => r.kind)).toEqual(["sale", "gold_in"]);

    const kept = rows[1];
    expect(kept).toMatchObject({
      kind: "gold_in",
      amount_pkr: 0,
      weight_g: 23.328,
      gold_category: "Bangles",
      purity: "22K",
      description: "Dukaan ke paas jama",
    });
  });

  it("puts it after the cash, in the order the counter does it", () => {
    expect(kinds({ ...BASE, keepsMetal: true, extras: { cashPkr: 20000 } })).toEqual([
      "sale",
      "payment",
      "gold_in",
    ]);
  });

  it("follows the piece to silver when the purity is a silver one", () => {
    expect(kinds({ ...BASE, keepsMetal: true, purity: "925" })).toEqual(["sale", "silver_in"]);
  });

  it("holds nothing without a weight, because there is nothing to hold", () => {
    expect(kinds({ ...BASE, keepsMetal: true, weightG: null })).toEqual(["sale"]);
    expect(kinds({ ...BASE, keepsMetal: true, weightG: 0 })).toEqual(["sale"]);
  });

  it("is a thing only a sale can be", () => {
    expect(kinds({ ...BASE, kind: "purchase", keepsMetal: true })).toEqual(["purchase"]);
    expect(kinds({ ...BASE, kind: "payment", keepsMetal: true })).toEqual(["payment"]);
  });

  it("leaves the money alone: metal is held, not owed", () => {
    /* The rupees are the sale's. A row carrying no amount cannot move the
       balance, which is the whole point of keeping the two totals apart. */
    expect(netEffectOf({ ...BASE, keepsMetal: true })).toBe(netEffectOf(BASE));
  });

  it("keeps the piece on the kept row, so the book says what is in the safe", () => {
    const kept = entryRows({ ...BASE, keepsMetal: true, description: "Bridal set" })[1];
    expect(kept?.gold_category).toBe("Bangles");
    expect(kept?.weight_g).toBe(23.328);
  });
});
