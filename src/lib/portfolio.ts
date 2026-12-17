/**
 * My Gold Portfolio: what a customer holds, what it cost, and what it is worth.
 *
 * Pure arithmetic. Rows in, figures out -- no React, no network, no Supabase
 * client. Everything here is driven from gold_portfolio_transactions and a rate
 * snapshot, so the website, the app and a test can all reach the same answer
 * from the same two inputs.
 *
 * THE RULES THIS FILE EXISTS TO KEEP, all of them from the audit:
 *
 *   1. Integer paisa and integer milligrams for every running total. A cost
 *      basis is repeated addition and 0.1 + 0.2 is not 0.3 in a double, which
 *      is why customers.ts does the same and why toPaisa and toMilligrams are
 *      imported rather than copied.
 *   2. Making charges are COST and never recoverable gold value. They enter the
 *      basis and never come back out, which is what makes a first sale look as
 *      bad as it really is.
 *   3. A purity with no rate is NOT priced at a neighbour's rate, and a total
 *      that is missing a holding is not published as a total. It goes to null,
 *      and the screen says which purity is missing.
 *   4. A rate the shop did not publish is an ESTIMATE and says so. The board is
 *      hand-typed most mornings and agrees with the pathor ladder on only
 *      16-24 of 102 days, so "what the rule would have given" is a different
 *      claim from "what the shop published".
 *   5. Realised and unrealised never mix, and neither is called profit.
 *
 * The valuation basis is the BOARD rate -- what the shop sells that purity at,
 * through sellingRateFor. The owner chose that on 17 December over the 20K
 * buy-back; the figure is what the gold is worth at today's board, not what a
 * customer would net by selling it back, which is lower by the kaat. Nothing in
 * this file calls it a realisable figure.
 */

import { toMilligrams, toPaisa } from "./customers";
import {
  boardSells,
  type MetalRate,
  type RateSnapshot,
  sellingRateFor,
  TOLA_IN_GRAMS,
} from "./rates";

/** Gold acquired, or gold disposed of. The schema allows no third direction. */
export type PortfolioKind = "purchase" | "sale";

/**
 * One row of gold_portfolio_transactions, as PostgREST hands it over.
 *
 * The numeric columns are `number | string` for the reason customers.ts gives:
 * PostgREST serialises numeric as a JSON number, but a client or proxy
 * configured to preserve numeric precision sends it as text, and a silent
 * Number() on the wrong one is how a total goes quietly wrong.
 */
export type PortfolioEntry = {
  id: string;
  kind: PortfolioKind;
  happened_on: string;
  weight_g: number | string;
  purity: string;
  karat: number | string;
  rate_per_tola_pkr: number | string;
  amount_paid_pkr: number | string;
  making_charges_pkr: number | string;
  other_charges_pkr: number | string;
  /** Generated: amount_paid + making_charges + other_charges. */
  total_cost_pkr: number | string;
  is_adjustment: boolean;
  counterparty: string | null;
  notes: string | null;
  created_at: string;
};

/** What a customer holds of one purity, before any rate is applied. */
export type PortfolioHolding = {
  purity: string;
  karat: number;
  grams: number;
  /**
   * The same gold expressed as pure 24K: grams x karat / 24.
   *
   * A DISPLAY figure and never a valuation input. Pricing 22K by converting to
   * pure gold and applying the 24K rate overstates it by 1.46%, because this
   * board's 24K row is the pathor row's neighbour and the ladder is anchored on
   * pathor (23.65K), not on 24K. Valuation goes through the purity's own rate.
   */
  pureGrams: number;
  /** All-in acquisition cost of what is still held, making charges included. */
  costBasisPkr: number;
  /**
   * Cost basis per tola of actual weight. Deliberately not called a rate: it
   * carries making and other charges, so it is what the customer paid to own a
   * tola of this purity, not a gold rate to compare against the board.
   */
  averageCostPerTolaPkr: number | null;
  /** Trading totals. Adjustments are excluded: a re-weighing is not a purchase. */
  boughtGrams: number;
  soldGrams: number;
  /** Banked. Proceeds less the cost basis the sales carried away with them. */
  realisedPkr: number;
};

/** A holding priced at a rate, or explicitly not priced. */
export type PortfolioValuation = PortfolioHolding & {
  rate?: MetalRate;
  /**
   * True when the rate was worked out from pathor rather than read from a
   * published row -- an estimate, and labelled as one wherever it is shown.
   */
  estimated: boolean;
  marketValuePkr: number | null;
  /** Market value less cost basis. Never called profit: the gold is unsold. */
  unrealisedPkr: number | null;
  returnPct: number | null;
};

export type PortfolioSummary = {
  holdings: PortfolioValuation[];
  grams: number;
  pureGrams: number;
  costBasisPkr: number;
  /**
   * Null when ANY held purity could not be priced.
   *
   * The alternative is a total that silently omits a holding, which reads as a
   * loss the customer has not made. Rule 3: the screen says which purity is
   * missing rather than quietly answering a different question.
   */
  marketValuePkr: number | null;
  unrealisedPkr: number | null;
  returnPct: number | null;
  realisedPkr: number;
  /** Purities held with no rate available at all. */
  unpriced: string[];
  /** Purities priced from a derived rate, so the total is an estimate. */
  estimated: string[];
  /**
   * True when the book itself does not add up -- a sale larger than the holding
   * it came out of. The database refuses to store one, so this should never be
   * true; if it is, the screen says so instead of printing negative gold.
   */
  inconsistent: boolean;
  /** The rate date and publish moment the valuation used. */
  asOf?: string | undefined;
  publishedAt?: string | undefined;
};

/** "22K" -> 22. NaN for anything unreadable, which then propagates. */
function karatOf(entry: PortfolioEntry): number {
  const raw = typeof entry.karat === "string" ? Number(entry.karat.trim()) : entry.karat;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : NaN;
}

/**
 * Oldest first, which the weighted average depends on.
 *
 * happened_on is the customer's own date, so two entries can share one; the
 * created_at tiebreak keeps a purchase and a same-day sale of it in the order
 * they were actually filed. Without it a sale could be processed before the
 * purchase that covers it and look like an oversell.
 */
export function sortEntries(entries: readonly PortfolioEntry[]): PortfolioEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.happened_on.localeCompare(b.happened_on) || a.created_at.localeCompare(b.created_at),
  );
}

type Pool = {
  purity: string;
  karat: number;
  milligrams: number;
  basisPaisa: number;
  realisedPaisa: number;
  boughtMg: number;
  soldMg: number;
  broken: boolean;
};

/**
 * Walk the book and pool it by purity.
 *
 * THE WEIGHTED AVERAGE, which is the whole of the accounting:
 *
 *   purchase  grams += weight; basis += total_cost
 *   sale      share     = weight / grams        <- BEFORE the subtraction
 *             allocated = basis * share
 *             realised += proceeds - allocated
 *             grams    -= weight
 *             basis    -= allocated
 *
 * A partial sale takes its proportional slice of the basis away with it, so the
 * basis left behind still belongs to the gold left behind. Taking the share
 * after the subtraction would divide by the remaining holding and allocate too
 * much -- and divide by zero on a sale of everything.
 *
 * Pooled per purity rather than across the portfolio because 22K and 24K are
 * not the same asset and have their own rates; averaging their costs together
 * would produce a basis that belongs to neither.
 */
function pools(entries: readonly PortfolioEntry[]): Map<string, Pool> {
  const byPurity = new Map<string, Pool>();

  for (const entry of sortEntries(entries)) {
    let pool = byPurity.get(entry.purity);
    if (!pool) {
      pool = {
        purity: entry.purity,
        karat: karatOf(entry),
        milligrams: 0,
        basisPaisa: 0,
        realisedPaisa: 0,
        boughtMg: 0,
        soldMg: 0,
        broken: false,
      };
      byPurity.set(entry.purity, pool);
    }

    const mg = toMilligrams(entry.weight_g);
    const costPaisa = toPaisa(entry.total_cost_pkr);
    const proceedsPaisa = toPaisa(entry.amount_paid_pkr);
    const otherPaisa = toPaisa(entry.other_charges_pkr);

    /*
     * An unreadable figure makes the pool NaN rather than being skipped.
     *
     * The same choice customers.ts makes: a row left out of a total produces a
     * number that looks perfectly reasonable and is wrong, while NaN reaches
     * the screen as a dash and gets reported. A silently dropped purchase is
     * the one failure this module is arranged to avoid.
     */
    if (mg === null || costPaisa === null || proceedsPaisa === null || otherPaisa === null) {
      pool.milligrams = NaN;
      pool.basisPaisa = NaN;
      pool.realisedPaisa = NaN;
      continue;
    }

    if (entry.kind === "purchase") {
      pool.milligrams += mg;
      pool.basisPaisa += costPaisa;
      if (!entry.is_adjustment) pool.boughtMg += mg;
      continue;
    }

    if (!entry.is_adjustment) pool.soldMg += mg;

    if (pool.milligrams <= 0) {
      /* A sale out of nothing. The holdings trigger refuses to store one, so
       * this is a book that has been edited into an impossible state. */
      pool.broken = true;
      pool.soldMg -= entry.is_adjustment ? 0 : mg;
      continue;
    }

    const sold = Math.min(mg, pool.milligrams);
    if (sold < mg) pool.broken = true;

    /* Rounded to the paisa, because a share of a basis is a fraction and the
     * basis has to stay an integer for the next entry to add exactly. */
    const allocated = Math.round((pool.basisPaisa * sold) / pool.milligrams);

    /*
     * Proceeds NET of the cost of selling. other_charges on a sale is a
     * commission or a courier, which the customer did not receive, so it is
     * subtracted from what they realised rather than added to it.
     */
    pool.realisedPaisa += proceedsPaisa - otherPaisa - allocated;
    pool.milligrams -= sold;
    pool.basisPaisa -= allocated;
  }

  return byPurity;
}

const mgToGrams = (mg: number) => mg / 1000;
const paisaToRupees = (paisa: number) => paisa / 100;

/** What a customer holds, per purity, with no rate applied. Highest karat first. */
export function holdings(entries: readonly PortfolioEntry[]): PortfolioHolding[] {
  return [...pools(entries).values()]
    .map((pool) => {
      const grams = mgToGrams(pool.milligrams);
      const costBasisPkr = paisaToRupees(pool.basisPaisa);
      const tolas = grams / TOLA_IN_GRAMS;

      return {
        purity: pool.purity,
        karat: pool.karat,
        grams,
        pureGrams: mgToGrams(Math.round((pool.milligrams * pool.karat) / 24)),
        costBasisPkr,
        averageCostPerTolaPkr: tolas > 0 ? Math.round(costBasisPkr / tolas) : null,
        boughtGrams: mgToGrams(pool.boughtMg),
        soldGrams: mgToGrams(pool.soldMg),
        realisedPkr: paisaToRupees(pool.realisedPaisa),
      };
    })
    .sort((a, b) => b.karat - a.karat || a.purity.localeCompare(b.purity));
}

/**
 * Price one holding at today's board.
 *
 * `estimated` is whether sellingRateFor worked the rate out from pathor rather
 * than reading the board's own selling row -- the estimate flag audit 3.5(b)
 * found missing. It asks boardSells and not "is there a row for this purity":
 * 20K has a row every day, but it is the shop's buying rate, and a 20K holding
 * is still valued at a selling rate worked out from pathor.
 */
export function valueHolding(
  holding: PortfolioHolding,
  snapshot: RateSnapshot | undefined,
): PortfolioValuation {
  const rate = sellingRateFor(snapshot, holding.purity);

  if (!rate) {
    return {
      ...holding,
      estimated: false,
      marketValuePkr: null,
      unrealisedPkr: null,
      returnPct: null,
    };
  }

  /* Priced per gram, because a holding is an accumulated weight in grams and
   * not a figure the customer typed in tola. */
  const marketValuePkr = Math.round(holding.grams * rate.perGram);
  const unrealisedPkr = marketValuePkr - holding.costBasisPkr;

  return {
    ...holding,
    rate,
    estimated: !boardSells(holding.purity),
    marketValuePkr,
    unrealisedPkr,
    returnPct: holding.costBasisPkr > 0 ? (unrealisedPkr / holding.costBasisPkr) * 100 : null,
  };
}

/**
 * The dashboard, from the book and a snapshot.
 *
 * A purity the customer has sold out of is kept in `holdings` -- its realised
 * figure is still theirs -- but contributes no weight, no basis and no market
 * value, and is never counted as unpriced.
 */
export function summarise(
  entries: readonly PortfolioEntry[],
  snapshot: RateSnapshot | undefined,
): PortfolioSummary {
  const valued = holdings(entries).map((holding) => valueHolding(holding, snapshot));

  const held = valued.filter((h) => h.grams > 0 || Number.isNaN(h.grams));
  const unpriced = held.filter((h) => h.marketValuePkr === null).map((h) => h.purity);
  const estimated = held.filter((h) => h.estimated).map((h) => h.purity);

  const sum = (pick: (h: PortfolioValuation) => number) =>
    valued.reduce((total, h) => total + pick(h), 0);

  const costBasisPkr = sum((h) => h.costBasisPkr);
  const marketValuePkr =
    unpriced.length > 0 ? null : held.reduce((total, h) => total + (h.marketValuePkr ?? 0), 0);
  const unrealisedPkr = marketValuePkr === null ? null : marketValuePkr - costBasisPkr;

  return {
    holdings: valued,
    grams: sum((h) => h.grams),
    pureGrams: sum((h) => h.pureGrams),
    costBasisPkr,
    marketValuePkr,
    unrealisedPkr,
    returnPct:
      unrealisedPkr === null || costBasisPkr <= 0 ? null : (unrealisedPkr / costBasisPkr) * 100,
    realisedPkr: sum((h) => h.realisedPkr),
    unpriced,
    estimated,
    inconsistent: [...pools(entries).values()].some((pool) => pool.broken),
    asOf: snapshot?.date,
    publishedAt: snapshot?.publishedAt,
  };
}
