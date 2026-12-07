import { describe, expect, it } from "vitest";

import { STATEMENT_ENTRIES, statementFileName, statementShareMessage } from "@/lib/share";
import type { LedgerEntry } from "@/lib/customers";

/**
 * The statement a customer forwards from their own screen.
 *
 * What these tests are actually protecting: the message and the screen are two
 * renderings of one ledger, and the failure that matters is them disagreeing.
 * So the figures are asserted against the arithmetic, the directions against
 * the kinds, and the truncation against a count — not the layout, which is
 * allowed to change.
 */

/** The lines WhatsApp sets in a monospace face, fences excluded. */
function monospaceLines(message: string): string[] {
  return message
    .split("```")
    .filter((_, i) => i % 2 === 1)
    .flatMap((block) => block.split("\n"))
    .filter((line) => line.trim() !== "");
}

// Invented. No real customer's name, number or figures belong in this repo.
const AT = new Date("2026-12-02T12:40:00Z"); // 5:40 PM in Pakistan.

function entry(over: Partial<LedgerEntry> & Pick<LedgerEntry, "kind" | "amount_pkr">): LedgerEntry {
  return {
    id: over.id ?? Math.random().toString(36).slice(2),
    happened_on: over.happened_on ?? "2026-11-20",
    description: over.description ?? null,
    /*
     * The four debit kinds, spelled out rather than read from directionOf, so
     * these fixtures stand on their own: a test whose expected signs come from
     * the code under test agrees with that code even when both are wrong.
     * This list mirrors the generated column in the silver-and-sale migration.
     */
    signed_amount_pkr:
      over.signed_amount_pkr ??
      (["sale", "charge", "deduction", "payout"].includes(over.kind)
        ? Number(over.amount_pkr)
        : -Number(over.amount_pkr)),
    kind: over.kind,
    amount_pkr: over.amount_pkr,
    gold_category: over.gold_category ?? null,
    purity: over.purity ?? null,
    weight_g: over.weight_g ?? null,
    /* And the same for the two metals: in is positive, out is negative, and a
     * weight on anything else counts for neither. */
    signed_weight_g:
      over.signed_weight_g ??
      (over.kind === "gold_in"
        ? Number(over.weight_g ?? 0)
        : over.kind === "gold_out"
          ? -Number(over.weight_g ?? 0)
          : 0),
    signed_silver_g:
      over.signed_silver_g ??
      (over.kind === "silver_in"
        ? Number(over.weight_g ?? 0)
        : over.kind === "silver_out"
          ? -Number(over.weight_g ?? 0)
          : 0),
  };
}

const LEDGER: LedgerEntry[] = [
  entry({ kind: "payment", amount_pkr: 50000, happened_on: "2026-11-28", description: "Cash" }),
  entry({ kind: "charge", amount_pkr: 4500, happened_on: "2026-11-24", description: "Polish" }),
  entry({
    kind: "sale",
    amount_pkr: 125000,
    happened_on: "2026-11-20",
    description: "Bangles",
  }),
];

describe("statementFileName", () => {
  it("names the shop, the customer and the day, and not the mobile number", () => {
    expect(statementFileName("Bilal Test", AT, "jpg")).toBe(
      "al-madina-hisaab-bilal-test-2026-12-02.jpg",
    );
    expect(statementFileName("Bilal Test", AT, "pdf")).toBe(
      "al-madina-hisaab-bilal-test-2026-12-02.pdf",
    );
  });

  it("stays a usable file name when the name is written in Urdu script", () => {
    expect(statementFileName("\u0628\u0644\u0627\u0644", AT, "pdf")).toBe(
      "al-madina-hisaab-2026-12-02.pdf",
    );
  });

  it("keeps punctuation and spaces out of it", () => {
    expect(statementFileName("Hajji M. Akram & Sons", AT)).toBe(
      "al-madina-hisaab-hajji-m-akram-sons-2026-12-02.jpg",
    );
  });
});

describe("statementShareMessage", () => {
  const text = statementShareMessage({ name: "Ayesha Test", entries: LEDGER, at: AT });

  it("leads with the shop, the customer and when it was made", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("*Al-Madina Jewellers*");
    expect(lines[1]).toBe("Hisaab — Ayesha Test");
    // The date and time are Pakistan's, not the reader's device's.
    expect(lines[2]).toBe("Wed 2 Dec · 5:40 PM");
  });

  it("states the balance the arithmetic gives, not a figure of its own", () => {
    // 125,000 + 4,500 − 50,000.
    expect(text).toContain("Baqaya: *Rs. 79,500*");
    expect(text).toContain("Aap ke zimme");
  });

  it("carries the two totals", () => {
    /* "Liya" and "Diya" rather than "Kharidari" and "Wasooli": a purchase is
       now the shop buying, so the old words named the wrong side. */
    expect(text).toContain("Liya");
    expect(text).toContain("Rs. 129,500");
    expect(text).toContain("Diya");
    expect(text).toContain("Rs.  50,000");
  });

  it("signs each entry by its kind's direction", () => {
    expect(text).toContain("+ 125,000");
    expect(text).toContain("+   4,500");
    expect(text).toContain("-  50,000");
  });

  it("names every entry and dates it", () => {
    expect(text).toContain("Bangles");
    expect(text).toContain("Polish");
    expect(text).toContain("Cash");
    expect(text).toContain("20 Nov");
  });

  it("falls back to the kind for an entry the shop filed without a description", () => {
    const bare = statementShareMessage({
      name: "Bilal Test",
      entries: [entry({ kind: "discount", amount_pkr: 1500 })],
      at: AT,
    });
    expect(bare).toContain("Riayat");
  });

  it("uses WhatsApp's own markup, never doubled asterisks", () => {
    expect(text).not.toContain("**");
    // Monospace blocks come in pairs, or WhatsApp prints the backticks.
    expect(text.split("```").length - 1).toBe(4);
  });

  it("says the shop is holding the money when the balance is a credit", () => {
    const credit = statementShareMessage({
      name: "Bilal Test",
      entries: [entry({ kind: "payment", amount_pkr: 20000 })],
      at: AT,
    });
    expect(credit).toContain("Jama: *Rs. 20,000*");
    expect(credit).toContain("Dukaan ke paas");
    expect(credit).not.toContain("Baqaya");
  });

  it("calls a settled account settled rather than printing a zero and leaving it", () => {
    const clear = statementShareMessage({
      name: "Bilal Test",
      entries: [
        entry({ kind: "sale", amount_pkr: 9000 }),
        entry({ kind: "payment", amount_pkr: 9000 }),
      ],
      at: AT,
    });
    expect(clear).toContain("Rs. 0");
    expect(clear).toContain("Hisaab barabar");
  });

  it("tells the customer to come in when the ledger cannot be read", () => {
    const broken = statementShareMessage({
      name: "Bilal Test",
      entries: [entry({ kind: "purchase", amount_pkr: 1000, signed_amount_pkr: "" })],
      at: AT,
    });
    // Not a silent dash: an unreadable balance is the one case worth a sentence.
    expect(broken).toContain("dukaan se raabta karein");
  });

  it("holds an empty ledger to one line and no columns", () => {
    const empty = statementShareMessage({ name: "Bilal Test", entries: [], at: AT });
    expect(empty).toContain("Abhi koi entry nahi.");
    expect(empty).not.toContain("```");
    expect(empty).not.toContain("Tafseel");
  });

  it("shortens a long book and says how much it left out", () => {
    const many = Array.from({ length: STATEMENT_ENTRIES + 4 }, (_, i) =>
      entry({ kind: "purchase", amount_pkr: 1000 + i, description: `Piece ${i}` }),
    );
    const long = statementShareMessage({ name: "Bilal Test", entries: many, at: AT });

    expect(long).toContain("Piece 0");
    expect(long).toContain(`Piece ${STATEMENT_ENTRIES - 1}`);
    // The oldest four are not in the message, and the message admits it.
    expect(long).not.toContain(`Piece ${STATEMENT_ENTRIES}`);
    expect(long).toContain("aur 4 purani entries");

    // The balance is still the whole book's, not the fifteen shown.
    const total = many.reduce((sum, e) => sum + Number(e.amount_pkr), 0);
    expect(long).toContain(`*Rs. ${total.toLocaleString("en-US")}*`);
  });

  it("says entry, not entries, when one is left out", () => {
    const many = Array.from({ length: STATEMENT_ENTRIES + 1 }, (_, i) =>
      entry({ kind: "purchase", amount_pkr: 1000, description: `Piece ${i}` }),
    );
    expect(statementShareMessage({ name: "Bilal Test", entries: many, at: AT })).toContain(
      "aur 1 purani entry.",
    );
  });

  it("signs off with the number the shop answers, which is the WhatsApp one", () => {
    // Not SITE.phones, the landline pair. Somebody reading this on WhatsApp
    // will reply on WhatsApp, and a number nobody watches there is a dead end.
    expect(text).toContain("+92 54 6502244");
    expect(statementShareMessage({ name: "Bilal Test", entries: [], at: AT })).toContain(
      "+92 54 6502244",
    );
  });

  it("does not put the customer's mobile number in a forwardable message", () => {
    const withNumber = statementShareMessage({
      name: "Ayesha Test",
      entries: LEDGER,
      at: AT,
    });
    expect(withNumber).not.toContain("923001112233");
    expect(withNumber).not.toContain("0300");
  });

  it("trims a description long enough to wrap the monospace block", () => {
    const wordy = statementShareMessage({
      name: "Bilal Test",
      entries: [
        entry({
          kind: "purchase",
          amount_pkr: 1000,
          description: "Bridal set with matching tika and jhumkay",
        }),
      ],
      at: AT,
    });
    expect(wordy).toContain("Bridal set …");
    /*
     * The monospace lines are the ones that must fit: WhatsApp does not wrap a
     * code block, it scrolls it sideways, so a line too long for the screen
     * takes the whole column of figures off the edge with it. The prose around
     * the block wraps like any other message and is not measured here.
     */
    for (const line of monospaceLines(wordy)) expect(line.length).toBeLessThanOrEqual(34);
  });

  /*
   * Gold on the statement. The weight the shop holds is a second thing owed,
   * in grams, and these say so on the message as well as on the screens.
   */
  const GOLD: LedgerEntry[] = [
    entry({
      kind: "gold_in",
      amount_pkr: 0,
      weight_g: 23.328,
      signed_weight_g: 23.328,
      gold_category: "Bangles",
      purity: "22K",
      happened_on: "2026-11-26",
      description: "Purani chooriyan",
    }),
    entry({ kind: "charge", amount_pkr: 2000, happened_on: "2026-11-24", description: "Banwai" }),
  ];

  it("gives the gold its own line, grams first, saying who holds it", () => {
    const gold = statementShareMessage({ name: "Bilal Test", entries: GOLD, at: AT });
    expect(gold).toContain("Sona: *23.328 g · 2.000 tola*");
    expect(gold).toContain("Dukaan ke paas");
  });

  it("names all three even where one of them is nothing", () => {
    /* Rupees, sona and chandi, as the account screen shows them: the
       customer reads this beside those same three figures, so a line that is
       simply missing is a line they have to go and check. */
    const money = statementShareMessage({ name: "Bilal Test", entries: LEDGER, at: AT });
    expect(money).toContain("Sona: *0.000 g · 0.000 tola*");
    expect(money).toContain("Chandi: *0.000 g · 0.000 tola*");
    expect(money).toContain("Dukaan ke paas kuch nahi");
    // The unit footnote belongs to the table, and no entry here is a weight.
    expect(money).not.toContain("g = gram");
  });

  it("puts the metal first when the rupees are square and the shop holds some", () => {
    const held = statementShareMessage({
      name: "Bilal Test",
      entries: [entry({ kind: "gold_in", amount_pkr: 0, weight_g: 23.328 })],
      at: AT,
    });
    /* The order the account screen uses, decided by the same function: money
       leads whenever any is owed either way, and the metal does when it is
       the only thing outstanding. */
    expect(held.indexOf("Sona:")).toBeLessThan(held.indexOf("Baqaya:"));
  });

  it("prints a gold entry as weight, not as the zero rupees it carries", () => {
    const gold = statementShareMessage({ name: "Bilal Test", entries: GOLD, at: AT });
    const row = monospaceLines(gold).find((line) => line.includes("Purani"));
    expect(row).toContain("+ 23.328g");
    // The day carries its year, as the screens do.
    expect(row).toMatch(/^26 Nov 2026 /);
    // The rupee figure it carries is zero, and zero is not on the line.
    expect(row).not.toContain("Rs");
    expect(row).not.toMatch(/\s0$/);
    // And the unit is named, once, under the block.
    expect(gold).toContain("PKR \u00b7 g = gram");
  });

  it("keeps a mixed block inside the width WhatsApp will not wrap", () => {
    const gold = statementShareMessage({
      name: "Bilal Test",
      entries: [...GOLD, ...LEDGER],
      at: AT,
    });
    for (const line of monospaceLines(gold)) expect(line.length).toBeLessThanOrEqual(34);
  });

  it("reads a gold_out as the shop giving the metal back", () => {
    const back = statementShareMessage({
      name: "Bilal Test",
      entries: [
        entry({
          kind: "gold_out",
          amount_pkr: 0,
          weight_g: 11.664,
          signed_weight_g: -11.664,
          description: "Wapas",
        }),
      ],
      at: AT,
    });
    const row = monospaceLines(back).find((line) => line.includes("Wapas"));
    expect(row).toContain("- 11.664g");
    // Nothing is held any more, so the standing line is the overdrawn one.
    expect(back).toContain("Zyada nikla");
  });
});

describe("rows filed with a kind the form no longer offers", () => {
  /* charge, deduction and discount stopped being offered for NEW entries when
     they moved inside the sale and the purchase. Rows already filed with them
     are customers' history and must read exactly as they did: named by their
     kind when they carry no note, signed the way the database signs them, and
     counted in the balance. */
  const OLD: LedgerEntry[] = [
    entry({ kind: "sale", amount_pkr: 100000, happened_on: "2026-11-10", description: "Ring" }),
    entry({ kind: "charge", amount_pkr: 3000, happened_on: "2026-11-11" }),
    entry({ kind: "deduction", amount_pkr: 2000, happened_on: "2026-11-12" }),
    entry({ kind: "discount", amount_pkr: 5000, happened_on: "2026-11-13" }),
  ];
  const text = statementShareMessage({ name: "Ayesha Test", entries: OLD, at: AT });

  it("still names each one by its kind", () => {
    // Cut to fit the column, as every long name is.
    expect(text).toContain("Banwai / ma…");
    expect(text).toContain("Kaat");
    expect(text).toContain("Riayat");
  });

  it("still signs and counts each one", () => {
    // 100,000 + 3,000 + 2,000 - 5,000.
    expect(text).toContain("Baqaya: *Rs. 100,000*");
    expect(text).toContain("+   3,000");
    expect(text).toContain("+   2,000");
    expect(text).toContain("-   5,000");
  });
});
