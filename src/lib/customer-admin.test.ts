import { describe, expect, it } from "vitest";

import {
  customerWhatsAppLink,
  entryRows,
  extraBoxesFor,
  netEffectOf,
  newPinMessage,
  welcomeMessage,
  type NewEntry,
} from "@/lib/customer-admin";
import { directionOf, normaliseCustomerPhone } from "@/lib/customers";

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
 * WHAT THIS FILE IS REALLY GUARDING. The sale form and the purchase form show
 * the same three boxes, and two of them point in OPPOSITE directions on the
 * two sides of the counter: money off a sale reduces what the customer owes,
 * money off a purchase reduces what the shop pays them. File a purchase's
 * deduction as a `discount` and the balance comes out wrong in the customer's
 * favour, with nothing on any screen looking odd -- the figure is just
 * quietly not the figure. So every extra box is pinned to the kind it files,
 * and the net effect is pinned to an arithmetic worked out here by hand.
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

  it("files a sale's polish, discount and cash as three rows of their own", () => {
    const rows = entryRows({
      ...BASE,
      extras: { polishPkr: 2000, discountPkr: 5000, cashPkr: 20000 },
    });

    /* Polish before the concession, so a statement reads the way the counter
       works it out: what it came to, then what came off. */
    expect(rows.map((r) => r.kind)).toEqual(["sale", "charge", "discount", "payment"]);
    expect(rows.map((r) => r.amount_pkr)).toEqual([100000, 2000, 5000, 20000]);
    expect(rows.map((r) => r.description)).toEqual(["22K bangles", "Polish", "Riayat", "Cash"]);
  });

  it("files a purchase's deduction as a deduction and its cash as a payout", () => {
    /*
     * The asymmetry, stated. On a purchase the shop owes the customer, so the
     * kaat it holds back and the cash it hands over both REDUCE that credit,
     * which is the +1 direction -- the opposite of what the same two boxes do
     * on a sale.
     */
    const rows = entryRows({
      ...BASE,
      kind: "purchase",
      amountPkr: 100000,
      extras: { discountPkr: 5000, cashPkr: 60000 },
    });

    expect(rows.map((r) => r.kind)).toEqual(["purchase", "deduction", "payout"]);
    expect(rows.map((r) => r.description)).toEqual(["22K bangles", "Kaat", "Cash diya"]);

    expect(directionOf("purchase")).toBe(-1);
    expect(directionOf("deduction")).toBe(1);
    expect(directionOf("payout")).toBe(1);
  });

  it("offers no polish box on a purchase, and files none even if asked", () => {
    // Polish is work the shop does on a piece it is selling, not on one it is
    // buying. The form hides the box; this makes sure the writer agrees.
    expect(extraBoxesFor("purchase")?.polish).toBeUndefined();
    expect(kinds({ ...BASE, kind: "purchase", extras: { polishPkr: 3000 } })).toEqual(["purchase"]);
  });

  it("leaves the piece off the extra rows", () => {
    /* The piece is described once, on the row that is about the piece.
       Repeating it would print the same weight three times down a statement
       and invite somebody to add the column up. */
    const rows = entryRows({ ...BASE, extras: { discountPkr: 5000, cashPkr: 20000 } });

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
        extras: { discountPkr: null, cashPkr: 0, polishPkr: -500 },
      }),
    ).toEqual(["sale"]);

    expect(kinds({ ...BASE, extras: { cashPkr: Number.NaN } })).toEqual(["sale"]);
    expect(kinds({ ...BASE, extras: {} })).toEqual(["sale"]);
    expect(kinds(BASE)).toEqual(["sale"]);
  });

  it("ignores the extras on a kind that has no boxes", () => {
    // A charge or a metal movement is one fact. Extras handed to it are a
    // caller's mistake, not a second row to invent.
    for (const kind of ["charge", "payment", "gold_in", "silver_out"] as const) {
      expect(
        kinds({ ...BASE, kind, extras: { discountPkr: 5000, cashPkr: 1000, polishPkr: 500 } }),
      ).toEqual([kind]);
      expect(extraBoxesFor(kind)).toBeNull();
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
    const rows = entryRows({ ...BASE, extras: { polishPkr: 1, discountPkr: 2, cashPkr: 3 } });
    expect(new Set(rows.map((r) => r.customer_id)).size).toBe(1);
    expect(new Set(rows.map((r) => r.happened_on))).toEqual(new Set(["2026-12-04"]));
  });
});

describe("netEffectOf", () => {
  it("is the sale plus the polish, less the discount and the cash", () => {
    // 100,000 + 2,000 - 5,000 - 20,000.
    expect(
      netEffectOf({ ...BASE, extras: { polishPkr: 2000, discountPkr: 5000, cashPkr: 20000 } }),
    ).toBe(77000);
  });

  it("is a credit on a purchase, trimmed by the kaat and the cash paid out", () => {
    // -100,000 + 5,000 + 60,000: the shop still owes 35,000.
    expect(
      netEffectOf({
        ...BASE,
        kind: "purchase",
        extras: { discountPkr: 5000, cashPkr: 60000 },
      }),
    ).toBe(-35000);
  });

  it("is zero on a metal kind, which moves no money at all", () => {
    expect(netEffectOf({ ...BASE, kind: "gold_in", amountPkr: 0 })).toBe(0);
  });

  it("lands on the exact paisa despite binary floating point", () => {
    /* Added as integers for the same reason the balance is: 0.1 + 0.2 is not
       0.3 in a double, and this figure is read out to a customer. */
    expect(netEffectOf({ ...BASE, amountPkr: 0.1, extras: { polishPkr: 0.2 } })).toBe(0.3);
  });

  it("says NaN rather than a figure it could not work out", () => {
    expect(netEffectOf({ ...BASE, amountPkr: Number.NaN })).toBeNaN();
  });
});

describe("extraBoxesFor", () => {
  it("names the kind each box will be filed as, so the form cannot guess", () => {
    expect(extraBoxesFor("sale")).toEqual({
      discount: { label: "Discount (Rs)", files: "discount" },
      cash: { label: "Cash paid (Rs)", files: "payment" },
      polish: { label: "Polish (Rs)", files: "charge" },
    });

    expect(extraBoxesFor("purchase")).toEqual({
      discount: { label: "Kaat / deduction (Rs)", files: "deduction" },
      cash: { label: "Cash given (Rs)", files: "payout" },
    });
  });

  it("agrees with what entryRows actually files", () => {
    /* The one invariant worth a test of its own: the words under a box and the
       row it produces are decided in two places, and they must not drift. */
    for (const kind of ["sale", "purchase"] as const) {
      const boxes = extraBoxesFor(kind);
      const rows = entryRows({
        ...BASE,
        kind,
        extras: { discountPkr: 10, cashPkr: 20, polishPkr: 30 },
      });

      const filed = rows.slice(1).map((row) => row.kind);
      const promised = [boxes?.polish?.files, boxes?.discount.files, boxes?.cash.files].filter(
        (k): k is NonNullable<typeof k> => Boolean(k),
      );

      expect(filed).toEqual(promised);
    }
  });
});
