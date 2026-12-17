/**
 * My Gold Portfolio: turning a filled-in form into a purchase or a sale.
 *
 * Pure. The form in the app hands over its boxes as they stand; this says
 * whether they make an entry and, if they do, the row the database will be
 * given. The database checks every one of these limits again
 * (gold_portfolio_transactions_limits, the guard trigger, the holdings
 * trigger), so nothing here is the last line. It is the first, and the one
 * that can point at the box that is wrong before a request is spent.
 *
 * THE UNITS. A weight may be entered in grams or in tola and a rate per gram
 * or per tola, because receipts are written both ways. The row always holds
 * grams and a rate per tola, at the tola every other portfolio figure uses
 * (TOLA_IN_GRAMS, through rates.ts).
 *
 * THE BOARD'S RATE is offered, never imposed. A purchase starts from what the
 * shop sells that purity at, and a sale from what the shop's own buy-back
 * starts from, so most people only check it. Whatever is typed wins: these
 * are the customer's own receipts, often from somewhere else and often from
 * years ago.
 */

import {
  BUY_KARAT,
  buyingRateFor,
  RATE_BOARD,
  rateFor,
  sellingRateFor,
  TOLA_IN_GRAMS,
  type RateSnapshot,
  type WeightUnit,
} from "./rates";
import { toMilligrams } from "./customers";
import { holdings, type PortfolioEntry, type PortfolioKind } from "./portfolio";

/** The purities a purchase can be filed at, as the board and the calculators
 *  name them. A sale is filed at a purity already held instead. */
export const ENTRY_PURITIES = ["24K", "23.65K", "22K", "21K", "20K", "18K"] as const;

/** The earliest day the database accepts. Wedding gold from 1994 is the point
 *  of the feature, so the floor is far back on purpose. */
export const EARLIEST_DAY = "1990-01-01";

/* The database's own ceilings, so the form says no before the server does. */
const MAX_GRAMS = 10_000;
const MAX_RATE_PER_TOLA = 1_000_000;
const MAX_RUPEES = 100_000_000;
export const MAX_COUNTERPARTY = 80;
export const MAX_NOTES = 300;

/* Half a milligram: the holdings trigger's own tolerance for an oversell. */
const HALF_MG = 0.0005;

export type { WeightUnit };

/** The form's boxes as they stand. A number box left empty is null. */
export type EntryForm = {
  kind: PortfolioKind;
  /** "2026-12-17", or "" when nothing is picked. */
  date: string;
  weight: number | null;
  weightUnit: WeightUnit;
  purity: string;
  rate: number | null;
  rateUnit: WeightUnit;
  amountPaid: number | null;
  /** Purchases only. Read as zero on a sale. */
  making: number | null;
  other: number | null;
  counterparty: string;
  notes: string;
};

/** The row, as gold_portfolio_transactions takes it. portfolio_id and id are
 *  added when it is saved. */
export type NewEntry = {
  kind: PortfolioKind;
  happened_on: string;
  weight_g: number;
  purity: string;
  rate_per_tola_pkr: number;
  amount_paid_pkr: number;
  making_charges_pkr: number;
  other_charges_pkr: number;
  counterparty: string | null;
  notes: string | null;
};

/** Which box is wrong. One at a time, top of the form first. */
export type EntryProblem =
  | "date"
  | "future"
  | "weight"
  | "oversell"
  | "purity"
  | "rate"
  | "amount"
  | "making"
  | "other"
  | "counterparty"
  | "notes";

export type ReadEntry = { ok: true; entry: NewEntry } | { ok: false; problem: EntryProblem };

const round = (value: number, places: number) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

/** A box with a usable figure in it: finite and not below zero. */
function figure(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0;
}

/** Grams, from a weight in either unit, to the milligram the column keeps. */
export function toGrams(weight: number, unit: WeightUnit): number {
  return round(unit === "g" ? weight : weight * TOLA_IN_GRAMS, 3);
}

/** A weight in grams, shown in either unit. Tola to the thousandth, which is
 *  what a receipt in tola is written to. */
export function fromGrams(grams: number, unit: WeightUnit): number {
  return unit === "g" ? round(grams, 3) : round(grams / TOLA_IN_GRAMS, 3);
}

/** A rate per tola, from a rate per gram or per tola, to the paisa. */
export function toRatePerTola(rate: number, unit: WeightUnit): number {
  return round(unit === "tola" ? rate : rate * TOLA_IN_GRAMS, 2);
}

/** A purity the database will take: "22K", "23.65K", above 0 and at most 24. */
export function isPurity(purity: string): boolean {
  const match = /^(\d+(?:\.\d+)?)K$/.exec(purity);
  if (!match?.[1]) return false;
  const karat = Number(match[1]);
  return karat > 0 && karat <= 24;
}

function isDay(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === text;
}

/**
 * The form, read.
 *
 * `today` is the shop's calendar day, which is the guard trigger's idea of
 * today too. `heldG` is how much of the chosen purity is held, in grams; on a
 * sale a weight above it is refused here, so the person is told which box to
 * change rather than getting the trigger's refusal after a round trip. The
 * trigger still decides: two phones can both pass this check.
 */
export function readEntry(form: EntryForm, today: string, heldG = 0): ReadEntry {
  const date = form.date.trim();
  if (!isDay(date) || date < EARLIEST_DAY) return { ok: false, problem: "date" };
  if (date > today) return { ok: false, problem: "future" };

  const grams = figure(form.weight) ? toGrams(form.weight, form.weightUnit) : 0;
  if (!(grams > 0) || grams > MAX_GRAMS) return { ok: false, problem: "weight" };
  if (form.kind === "sale" && grams > heldG + HALF_MG) return { ok: false, problem: "oversell" };

  const purityOk =
    form.kind === "purchase"
      ? (ENTRY_PURITIES as readonly string[]).includes(form.purity)
      : isPurity(form.purity);
  if (!purityOk) return { ok: false, problem: "purity" };

  const perTola = figure(form.rate) ? toRatePerTola(form.rate, form.rateUnit) : 0;
  if (!(perTola > 0) || perTola > MAX_RATE_PER_TOLA) return { ok: false, problem: "rate" };

  if (!figure(form.amountPaid) || form.amountPaid > MAX_RUPEES) {
    return { ok: false, problem: "amount" };
  }

  /* Making charges are what a buyer pays for the work in a piece. A sale has
   * none to record, so the box is not offered and nothing is read from it. */
  const making = form.kind === "purchase" ? (form.making ?? 0) : 0;
  if (!figure(making) || making > MAX_RUPEES) return { ok: false, problem: "making" };

  const other = form.other ?? 0;
  if (!figure(other) || other > MAX_RUPEES) return { ok: false, problem: "other" };

  const counterparty = form.counterparty.trim();
  if (counterparty.length > MAX_COUNTERPARTY) return { ok: false, problem: "counterparty" };

  const notes = form.notes.trim();
  if (notes.length > MAX_NOTES) return { ok: false, problem: "notes" };

  return {
    ok: true,
    entry: {
      kind: form.kind,
      happened_on: date,
      weight_g: grams,
      purity: form.purity,
      rate_per_tola_pkr: perTola,
      amount_paid_pkr: round(form.amountPaid, 2),
      making_charges_pkr: round(making, 2),
      other_charges_pkr: round(other, 2),
      counterparty: counterparty || null,
      notes: notes || null,
    },
  };
}

/** The board's figure for the rate box. `estimated` when the board does not
 *  publish this purity and the figure is worked out from pathor. */
export type BoardRate = { perTola: number; perGram: number; estimated: boolean };

/**
 * What the rate box starts at.
 *
 * A purchase: what the shop sells that purity at, which is also what the
 * dashboard values it at. A sale: where the shop's own buy-back starts, the
 * published row where there is one. Null with no published board: a rate the
 * shop did not set is not offered.
 */
export function boardRate(
  kind: PortfolioKind,
  purity: string,
  snapshot: RateSnapshot | undefined,
): BoardRate | null {
  if (!snapshot?.date) return null;
  const rate =
    kind === "purchase" ? sellingRateFor(snapshot, purity) : buyingRateFor(snapshot, purity);
  if (!rate) return null;

  /* Published means a row the shop typed for this side of the counter. The
   * 20K row is a buying rate, so it answers a sale and never a purchase: a
   * 20K purchase is priced from pathor like 21K and 18K, and says so. */
  const onBoard = RATE_BOARD.some((row) => row.karat === rate.karat);
  const published =
    kind === "purchase"
      ? onBoard
      : (onBoard || rate.karat === BUY_KARAT) && rateFor(snapshot, rate.karat) !== undefined;
  return { perTola: rate.perTola, perGram: rate.perGram, estimated: !published };
}

/** The gold's worth at a rate per tola, in whole rupees. Shown under the
 *  amount paid, so a difference between the two is seen rather than flagged. */
export function goldValue(grams: number, ratePerTola: number): number {
  return Math.round((grams / TOLA_IN_GRAMS) * ratePerTola);
}

/**
 * How much of each purity is held right now, in grams, for the sale form:
 * only what is held can be sold.
 *
 * `except` leaves one entry out, which is what editing a sale needs: the gold
 * that sale took is back on offer while it is being changed, or a sale could
 * never be corrected upwards, nor even saved again as it stands.
 */
export function heldByPurity(
  entries: readonly PortfolioEntry[],
  except?: string,
): Map<string, number> {
  const held = new Map<string, number>();
  const book = except === undefined ? entries : entries.filter((e) => e.id !== except);
  for (const pool of holdings(book)) {
    if (Number.isFinite(pool.grams) && pool.grams > HALF_MG) held.set(pool.purity, pool.grams);
  }
  return held;
}

// ---------------------------------------------------------------------------
// Changing an entry already in the book
// ---------------------------------------------------------------------------

/**
 * A saved entry, back in the form's boxes, to be corrected.
 *
 * In grams and per tola, which is how the row keeps it, and not in the
 * customer's preferred unit. Ten grams shown in tola is 0.857, and saved back
 * unchanged that is 9.996 g: opening an entry and saving it must not move its
 * weight. The unit switches are still there for whoever wants to retype it.
 */
export function formFromEntry(entry: PortfolioEntry): EntryForm {
  const figure = (value: number | string) => {
    const n = typeof value === "string" ? Number(value.trim()) : value;
    return Number.isFinite(n) ? n : null;
  };
  const charge = (value: number | string) => {
    const n = figure(value);
    return n === null || n === 0 ? null : n;
  };

  return {
    kind: entry.kind,
    date: entry.happened_on,
    weight: figure(entry.weight_g),
    weightUnit: "g",
    purity: entry.purity,
    rate: figure(entry.rate_per_tola_pkr),
    rateUnit: "tola",
    amountPaid: figure(entry.amount_paid_pkr),
    making: charge(entry.making_charges_pkr),
    other: charge(entry.other_charges_pkr),
    counterparty: entry.counterparty ?? "",
    notes: entry.notes ?? "",
  };
}

/**
 * The purity a change would leave sold beyond what was bought, or null when
 * the book still adds up.
 *
 * `replacement` is the entry's new shape, or null for deleting it. This is the
 * holdings trigger's own test, said here so the screen can say no before a
 * request is spent: per purity, everything bought less everything sold must
 * not go below zero. Like the trigger it adds totals and does not replay the
 * book in date order (plan section 4.2).
 *
 * Cutting a purchase that later sales were made from is the case it exists
 * for. Deleting a sale, or raising a purchase, can never trip it.
 */
export function shortfallAfter(
  entries: readonly PortfolioEntry[],
  id: string,
  replacement: NewEntry | null,
): string | null {
  const totals = new Map<string, number>();
  const add = (purity: string, kind: PortfolioKind, weight: number | string) => {
    const mg = toMilligrams(weight);
    const signed = mg === null ? NaN : kind === "purchase" ? mg : -mg;
    totals.set(purity, (totals.get(purity) ?? 0) + signed);
  };

  for (const entry of entries) {
    if (entry.id !== id) add(entry.purity, entry.kind, entry.weight_g);
  }
  if (replacement) add(replacement.purity, replacement.kind, replacement.weight_g);

  for (const [purity, mg] of totals) {
    /* Half a milligram, the trigger's tolerance; NaN is a book that cannot be
     * read, which is not this change's fault and is left to the server. */
    if (mg < -HALF_MG * 1000) return purity;
  }
  return null;
}
