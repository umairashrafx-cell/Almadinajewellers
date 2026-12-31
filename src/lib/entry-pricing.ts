/**
 * Pricing a ledger entry from the published rate.
 *
 * The admin's entry form used to take an amount in rupees and nothing else, so
 * the person at the counter worked the figure out on the calculator screen and
 * typed it across. This does that sum where the entry is filed, with the same
 * arithmetic as the calculator screen -- `sellingLine` and `buyingLine` from
 * counter-calc, which are the owner's spreadsheet formula for formula -- so the
 * form and /admin/calculator can never put two different prices on one piece.
 *
 * TWO SIDES OF THE COUNTER, TWO RATES. This is the part to get right:
 *
 *   sale      the customer takes a piece away. Its weight, PLUS the polish
 *             (so many grams for every tola), at the SELLING rate for its
 *             purity.
 *
 *   purchase  the shop buys old gold. Its weight, LESS the kaat (so many RATI
 *             for every tola), at the 24K rate. The kaat is what turns a
 *             piece of jewellery into the weight of pure gold it is worth,
 *             which is why the pure rate is the right one -- the owner's sheet
 *             and the calculator screen both work it this way.
 *
 * THE TWO UNITS ARE DIFFERENT ON PURPOSE. Polish is in grams per tola and kaat
 * is in rati per tola (96 rati to a tola), because that is how the owner's
 * sheet has them and how the counter says them. Each box is labelled with its
 * unit so a rati figure never goes into the polish box.
 *
 * A purchase is never priced at the selling rate for its purity, and never at
 * the 24K rate on its full weight unless it really is 24K: either would pay a
 * customer for gold that is not in the piece. So a purchase below 24K with no
 * kaat typed gets no figure at all. The shop decides the kaat after testing the
 * piece, and a kaat filled in for them is a kaat somebody stops checking.
 *
 * Nor is a kaat suggested from the purity. 22K is 2/24 short of pure, but the
 * board's 22K is built on pathor, not on 24K, so buying 22K at the 24K rate
 * less 2/24 pays MORE than the shop sells 22K for. What the purchase carries
 * instead is the figure the website's own buy-back starts from -- the weight at
 * the rate for its own purity, before any kaat -- and a flag when the priced
 * figure goes over it, which is the mistake that costs the shop money.
 *
 * Nothing is priced off the fallback snapshot. Those figures exist so a rate
 * band never renders empty; an entry in a customer's book priced off them would
 * be a debt nobody set.
 */

import { RATI_PER_TOLA, SHEET_TOLA_GRAMS, buyingLine, sellingLine } from "@/lib/counter-calc";
import { RATE_BOARD, buyingRateFor, rateFor, sellingRateFor, type RateSnapshot } from "@/lib/rates";

/** The two kinds that are priced. Every other kind is typed as it stands. */
export type PricedKind = "sale" | "purchase";

export function isPricedKind(kind: string): kind is PricedKind {
  return kind === "sale" || kind === "purchase";
}

/** What the form knows when it asks for a price. Grams throughout. */
export type PricingInput = {
  kind: PricedKind;
  /** "22K", "23.65K"... as the purity dropdown has it. Blank when not picked. */
  purity: string;
  weightG: number | null;
  /** Polish on a sale in GRAMS per tola; kaat on a purchase in RATI per tola.
   *  Null when blank. */
  perTola: number | null;
  /**
   * A rate the counter typed, in rupees per tola, instead of the board's.
   *
   * Null is the usual case and means the board decides. It exists because the
   * board is one rate for the whole day and a counter is not: a regular
   * customer is given a rupee or two off the tola, and gold bought from
   * somebody who is not a customer is argued over. Before this the only way to
   * price either was to type over the AMOUNT, which left the sum behind the
   * figure out of the book -- the note drops the rate line as soon as the
   * amount stops matching it. A typed rate keeps the whole working: weight,
   * polish or kaat, rate, amount, with the rate marked as typed.
   */
  ratePerTola?: number | null;
};

export type Pricing =
  | {
      ok: true;
      kind: PricedKind;
      /** Which row of the board the rate came from: "22K", or "24K" on a purchase. */
      rateKarat: string;
      /** The rate the amount was worked out at: the board's, or the typed one. */
      ratePerTola: number;
      /** What the board says for this purity, whether or not it was used. The
       *  form shows it beside a typed rate so the difference is visible. */
      boardPerTola: number;
      /** The rate came from the counter rather than from the board. */
      rateTyped: boolean;
      /** True when the board does not publish this purity and the rate is worked
       *  out from it, as 21K and 18K are. The form says so on screen. */
      derived: boolean;
      weightG: number;
      /** Grams per tola as used: zero when the box was left blank on a sale. */
      /** As typed, in its own unit -- grams of polish, or rati of kaat -- and
       *  zero when the box was left blank. */
      perTola: number;
      /** The polish added (sale) or the kaat taken off (purchase), in grams. */
      adjustG: number;
      /** The weight the rate is applied to. */
      pricedG: number;
      /** Whole rupees -- the counter does not quote paisa. */
      amount: number;
      /** On a purchase: the purity the website's buy-back is worked out at. The
       *  piece's own, or 22K when none is picked, the most jewellery is worth.
       *  Null on a sale. */
      buyBackKarat: string | null;
      /** On a purchase: what the website's buy-back gives for the same weight at
       *  that purity, before any kaat, in whole rupees. Null on a sale. */
      buyBack: number | null;
      /** On a purchase of jewellery: the priced figure is above that buy-back,
       *  which almost always means the kaat is too low. */
      overBuyBack: boolean;
    }
  | {
      ok: false;
      reason: "no-rate" | "no-weight" | "no-purity" | "needs-kaat" | "kaat-too-high";
    };

/** A figure the form can trust: finite and above zero. */
function positive(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

/** The karat in a purity label, "22K" -> 22. Null for anything that is not one. */
function karatOf(purity: string): number | null {
  const match = /^(\d+(?:\.\d+)?)K$/i.exec(purity.trim());
  if (!match?.[1]) return null;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) && value > 0 && value <= 24 ? value : null;
}

/** The board's own rate for what is being priced, before anybody types over
 *  it: the selling rate for the purity on a sale, the 24K rate on a purchase.
 *  Null when the board cannot answer. The form reads this to fill the rate box
 *  in, and priceEntry reads it so both see one rate. */
export type BoardRate = { karat: string; perTola: number; derived: boolean };

export function boardRateFor(
  kind: PricedKind,
  purity: string,
  snapshot: RateSnapshot | undefined,
): BoardRate | null {
  if (!snapshot?.date) return null;

  if (kind === "purchase") {
    const rate = rateFor(snapshot, "24K");
    return rate ? { karat: "24K", perTola: rate.perTola, derived: false } : null;
  }

  if (karatOf(purity) === null) return null;
  const rate = sellingRateFor(snapshot, purity);
  return rate
    ? { karat: rate.karat, perTola: rate.perTola, derived: !published(rate.karat) }
    : null;
}

/** Whether the board publishes this purity as it stands. */
function published(karat: string): boolean {
  return RATE_BOARD.some((row) => row.karat === karat);
}

export function priceEntry(input: PricingInput, snapshot: RateSnapshot | undefined): Pricing {
  // A rate nobody published is not a rate. See the note at the top.
  if (!snapshot?.date) return { ok: false, reason: "no-rate" };
  if (!positive(input.weightG)) return { ok: false, reason: "no-weight" };

  const weightG = input.weightG;
  const typed = input.perTola;
  const perTola = typed !== null && Number.isFinite(typed) && typed > 0 ? typed : 0;
  /* A rate typed at the counter. Anything that is not a figure above zero is
   * the box left alone, which means the board decides. */
  const askedRate = input.ratePerTola ?? null;
  const typedRate = positive(askedRate) ? askedRate : null;

  if (input.kind === "sale") {
    if (karatOf(input.purity) === null) return { ok: false, reason: "no-purity" };

    /* boardRateFor works 21K and 18K out from pathor, the same rule the
     * website's calculator uses, so a customer who checks the site gets the
     * figure the counter quoted. */
    const board = boardRateFor("sale", input.purity, snapshot);
    if (!board) return { ok: false, reason: "no-rate" };

    const ratePerTola = typedRate ?? board.perTola;
    const line = sellingLine(weightG, perTola, ratePerTola);
    return {
      ok: true,
      kind: "sale",
      rateKarat: board.karat,
      ratePerTola,
      boardPerTola: board.perTola,
      rateTyped: typedRate !== null,
      derived: board.derived,
      weightG,
      perTola,
      adjustG: line.polishGrams,
      pricedG: line.totalGrams,
      amount: Math.round(line.amount),
      buyBackKarat: null,
      buyBack: null,
      overBuyBack: false,
    };
  }

  // A purchase. Kaat of 96 rati is a whole tola: nothing left to pay for.
  if (perTola >= RATI_PER_TOLA) return { ok: false, reason: "kaat-too-high" };

  /* Blank kaat is only an answer for gold that is already pure. On anything
   * else it would pay the 24K rate for metal that is not in the piece. A purity
   * left blank is treated the same way: nobody has said it is pure. */
  const karat = karatOf(input.purity);
  if (perTola === 0 && karat !== 24) return { ok: false, reason: "needs-kaat" };

  const board = boardRateFor("purchase", input.purity, snapshot);
  if (!board) return { ok: false, reason: "no-rate" };

  const ratePerTola = typedRate ?? board.perTola;

  /* Kaat in rati per tola, straight into the sheet's own formula. */
  const line = buyingLine(weightG, perTola, ratePerTola);
  const amount = Math.round(line.amount);

  /* The website's buy-back, for comparison. Only jewellery is held to it: a
   * 24K piece or pathor is not jewellery, and a rate agreed for one is the
   * counter's own business. */
  const buying = buyingRateFor(snapshot, karat === null ? "22K" : input.purity);
  const buyBack = buying ? Math.round((weightG / SHEET_TOLA_GRAMS) * buying.perTola) : null;
  const jewellery = karat === null || karat <= 22;

  return {
    ok: true,
    kind: "purchase",
    rateKarat: "24K",
    ratePerTola,
    boardPerTola: board.perTola,
    rateTyped: typedRate !== null,
    derived: false,
    weightG,
    perTola,
    adjustG: weightG - line.pureGrams,
    pricedG: line.pureGrams,
    amount,
    buyBackKarat: buying?.karat ?? null,
    buyBack,
    overBuyBack: jewellery && buyBack !== null && amount > buyBack,
  };
}

/** "Rs 358,500" -- the way the board writes a rate. */
function rupees(value: number): string {
  return `Rs ${Math.round(value).toLocaleString("en-PK")}`;
}

/** Three decimals, as the scale reads. */
function grams(value: number): string {
  return `${value.toFixed(3)} g`;
}

/** "0.5 g/tola" for polish, "20 rati/tola" for kaat: always with its unit,
 *  because the two boxes take different ones. */
function unitOf(priced: Extract<Pricing, { ok: true }>): string {
  return `${priced.perTola} ${priced.kind === "sale" ? "g" : "rati"}/tola`;
}

/**
 * How the figure was reached, in one line, for under the form and for the
 * entry's note in the book:
 *
 *   10.000 g + polish 0.500 g/tola (0.429 g) = 10.429 g × 22K Rs 358,500/tola
 *   11.664 g − kaat 20 rati/tola (2.430 g) = 9.234 g × 24K Rs 397,000/tola
 *
 * The rate is named by its karat because on a purchase it is not the purity of
 * the piece, and that is the first thing anybody reading it back will ask.
 */
export function workingLine(priced: Extract<Pricing, { ok: true }>): string {
  const sale = priced.kind === "sale";
  /* A typed rate says so instead of saying where the board got it from: it did
   * not come from the board at all, and "worked out" beside a figure somebody
   * typed would be untrue. */
  const source = priced.rateTyped ? " (typed)" : priced.derived ? " (worked out)" : "";
  const rate = `${priced.rateKarat}${source} ${rupees(priced.ratePerTola)}/tola`;

  if (priced.perTola === 0) return `${grams(priced.weightG)} × ${rate}`;

  const word = sale ? "polish" : "kaat";
  const sign = sale ? "+" : "−";
  return (
    `${grams(priced.weightG)} ${sign} ${word} ${unitOf(priced)} (${grams(priced.adjustG)})` +
    ` = ${grams(priced.pricedG)} × ${rate}`
  );
}

/**
 * The note an entry is filed with.
 *
 * Polish and kaat used to be rows of their own, so the book showed them. Now
 * they are inside the amount, and a customer asking next month what kaat was
 * taken deserves an answer the book can give. So when the amount filed IS the
 * priced figure, the note carries the adjustment and the rate:
 *
 *   "Polish 2 g/tola · Rate Rs 362,500/tola"
 *   "Old bangles · Kaat 20 rati/tola · Rate 24K Rs 401,000/tola"
 *
 * The piece itself -- category, purity, weight -- is not repeated: it has
 * columns of its own and the book prints it on the line above. A purchase
 * names the 24K rate's karat, because it is not the purity of the piece.
 *
 * When the counter typed over the figure, the note is left as typed: a rate
 * line beside an amount it does not produce is a sum that does not add up, on
 * a page the customer reads.
 */
export function entryNote(
  description: string,
  pricing: Pricing | null,
  amountFiled: number,
): string {
  const typed = description.trim();
  if (!pricing?.ok || amountFiled !== pricing.amount) return typed;

  const sale = pricing.kind === "sale";
  const adjustment = pricing.perTola > 0 ? `${sale ? "Polish" : "Kaat"} ${unitOf(pricing)}` : null;
  /* A rate the counter set is written into the book as such. Next month the
   * question is why this piece was cheaper than the board that day, and the
   * answer belongs on the line rather than in somebody's memory. */
  const rate =
    `Rate ${sale ? "" : `${pricing.rateKarat} `}${rupees(pricing.ratePerTola)}/tola` +
    (pricing.rateTyped ? " (typed)" : "");

  const note = [typed, adjustment, rate]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  // The column holds 300. What the person typed is kept whole if anything is.
  return note.length <= 300 ? note : typed.slice(0, 300);
}
