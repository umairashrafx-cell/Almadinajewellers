/**
 * A customer's gold, valued the way the app values it, for the two
 * notifications that are about one person's gold rather than the board: the
 * weekly summary and the gain alert. See
 * supabase/migrations/20261219090000_portfolio_notifications.sql.
 *
 * THE FIRST HALF IS A COPY, and must stay identical to what it copies:
 *
 *   src/lib/portfolio.ts  sortEntries, pools, holdings, valueHolding, summarise
 *   src/lib/rates.ts      sellingRateFor, boardSells, normaliseGoldPurity,
 *                         rateFor, roundRateToHundred, perGramFromTola
 *   src/lib/customers.ts  toPaisa, toMilligrams
 *
 * An Edge Function cannot import the website's modules: it is deployed on its
 * own, with only the files in this folder. So the arithmetic is carried here,
 * trimmed of the comments that explain it (they are at the originals), and
 * portfolio.test.ts runs the same books through both and requires the same
 * answers. A change to the library that is not made here fails that test, not
 * a customer's notification.
 */

// ---------------------------------------------------------------------------
// The copy
// ---------------------------------------------------------------------------

export const TOLA_IN_GRAMS = 11.6638;

/** The board's own selling rows. Agreed with RATE_BOARD in src/lib/rates.ts. */
const BOARD_KARATS = ["24K", "23.65K", "22K", "999"] as const;

export type MetalRate = { karat: string; perGram: number; perTola: number };
export type RateSnapshot = { date: string; publishedAt?: string; rates: MetalRate[] };

export type PortfolioEntry = {
  id: string;
  kind: "purchase" | "sale";
  happened_on: string;
  weight_g: number | string;
  purity: string;
  karat: number | string | null;
  amount_paid_pkr: number | string;
  other_charges_pkr: number | string;
  total_cost_pkr: number | string;
  is_adjustment: boolean;
  created_at: string;
};

function toPaisa(amount: number | string): number | null {
  let rupees: number;
  if (typeof amount === "string") {
    const text = amount.trim();
    if (text === "") return null;
    rupees = Number(text);
  } else {
    rupees = amount;
  }
  if (typeof rupees !== "number" || !Number.isFinite(rupees)) return null;
  return Math.round(rupees * 100);
}

function toMilligrams(weight: number | string | null): number | null {
  if (weight === null) return null;
  let grams: number;
  if (typeof weight === "string") {
    const text = weight.trim();
    if (text === "") return null;
    grams = Number(text);
  } else {
    grams = weight;
  }
  if (typeof grams !== "number" || !Number.isFinite(grams)) return null;
  return Math.round(grams * 1000);
}

function roundRateToHundred(perTola: number): number {
  return Math.round(perTola / 100) * 100;
}

function perGramFromTola(perTola: number): number {
  return Math.round(perTola / TOLA_IN_GRAMS);
}

function rateFor(snapshot: RateSnapshot | undefined, karat: string): MetalRate | undefined {
  return snapshot?.rates.find((r) => r.karat === karat);
}

function normaliseGoldPurity(purity: string): { karat: string; value: number } | undefined {
  const match = /^(\d+(?:\.\d+)?)K$/i.exec(purity.trim());
  if (!match?.[1]) return undefined;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0 || value > 24) return undefined;
  return { karat: `${value}K`, value };
}

function boardSells(purity: string): boolean {
  const selected = normaliseGoldPurity(purity);
  return Boolean(selected && (BOARD_KARATS as readonly string[]).includes(selected.karat));
}

export function sellingRateFor(
  snapshot: RateSnapshot | undefined,
  purity: string,
): MetalRate | undefined {
  if (!snapshot?.date) return undefined;
  const selected = normaliseGoldPurity(purity);
  if (!selected) return undefined;
  if (boardSells(purity)) return rateFor(snapshot, selected.karat);
  const base = rateFor(snapshot, "23.65K") ?? rateFor(snapshot, "24K");
  if (!base) return undefined;
  const perTola = roundRateToHundred((base.perTola * selected.value) / 24);
  return { karat: selected.karat, perTola, perGram: perGramFromTola(perTola) };
}

export type PortfolioHolding = {
  purity: string;
  karat: number;
  grams: number;
  pureGrams: number;
  costBasisPkr: number;
  averageCostPerTolaPkr: number | null;
  boughtGrams: number;
  soldGrams: number;
  realisedPkr: number;
};

export type PortfolioValuation = PortfolioHolding & {
  rate?: MetalRate;
  estimated: boolean;
  marketValuePkr: number | null;
  unrealisedPkr: number | null;
  returnPct: number | null;
};

export type PortfolioSummary = {
  holdings: PortfolioValuation[];
  grams: number;
  pureGrams: number;
  costBasisPkr: number;
  marketValuePkr: number | null;
  unrealisedPkr: number | null;
  returnPct: number | null;
  realisedPkr: number;
  unpriced: string[];
  estimated: string[];
  inconsistent: boolean;
  asOf?: string | undefined;
  publishedAt?: string | undefined;
};

function karatOf(entry: PortfolioEntry): number {
  const raw = typeof entry.karat === "string" ? Number(entry.karat.trim()) : entry.karat;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : NaN;
}

function sortEntries(entries: readonly PortfolioEntry[]): PortfolioEntry[] {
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
      pool.broken = true;
      pool.soldMg -= entry.is_adjustment ? 0 : mg;
      continue;
    }

    const sold = Math.min(mg, pool.milligrams);
    if (sold < mg) pool.broken = true;

    const allocated = Math.round((pool.basisPaisa * sold) / pool.milligrams);
    pool.realisedPaisa += proceedsPaisa - otherPaisa - allocated;
    pool.milligrams -= sold;
    pool.basisPaisa -= allocated;
  }

  return byPurity;
}

const mgToGrams = (mg: number) => mg / 1000;
const paisaToRupees = (paisa: number) => paisa / 100;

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

// ---------------------------------------------------------------------------
// Not a copy: what the notifications make of it
// ---------------------------------------------------------------------------

/** Rows as the rate trigger posts them. */
export type PostedRates = Array<{ karat?: string; per_tola_pkr?: number; per_gram_pkr?: number }>;

/**
 * A snapshot from what the trigger posted, for the valuation above.
 *
 * `under` is read first and `over` laid on top of it: the board before a
 * correction is today's board with the rows that correction changed put back
 * as they were, and old_rows carries only those. Null when there is no date
 * or no usable row, since a valuation at no rate is not a valuation.
 */
export function snapshotFrom(
  date: string | undefined,
  under: PostedRates | undefined,
  over?: PostedRates,
): RateSnapshot | null {
  if (!date) return null;

  const byKarat = new Map<string, MetalRate>();
  for (const rows of [under, over]) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const perTola = Number(row?.per_tola_pkr);
      const perGram = Number(row?.per_gram_pkr);
      if (!row?.karat || !(perTola > 0) || !(perGram > 0)) continue;
      byKarat.set(row.karat, { karat: row.karat, perTola, perGram });
    }
  }

  return byKarat.size > 0 ? { date, rates: [...byKarat.values()] } : null;
}

/** The marks a customer can choose. Agreed with GAIN_MARKS in src/lib/push.ts. */
export const GAIN_MARKS = [0, 5, 10, 20] as const;

/**
 * Which way this save carried the gain across a mark, if it did.
 *
 * The rate target's rule (rateCrossings in index.ts), on a percentage: the
 * mark has to lie between where the gain was and where it is now, with the
 * new figure counting. Rising from 9.4% to 10.0% reaches a 10% mark; falling
 * from 10.0% to 9.4% leaves it. Staying above it, however many mornings, is
 * not news, so nothing has to be remembered per portfolio.
 */
export function gainCrossing(
  before: number | null,
  now: number | null,
  mark: number,
): "up" | "down" | null {
  if (before === null || now === null || !Number.isFinite(before) || !Number.isFinite(now)) {
    return null;
  }
  if (before < mark && now >= mark) return "up";
  if (before >= mark && now < mark) return "down";
  return null;
}

/**
 * Where one customer's gold stands for a notification: the gain over what was
 * paid, now and just before this save, and over the week when that is asked.
 *
 * Null when there is nothing honest to say: no gold held, a purity the board
 * cannot price (the screen would show no total either), or a book that does
 * not add up.
 */
export type GoldPosition = { now: number; before: number | null; week: number | null };

export function goldPosition(
  entries: readonly PortfolioEntry[],
  snapshots: { now: RateSnapshot; before: RateSnapshot | null; weekAgo: RateSnapshot | null },
): GoldPosition | null {
  const now = summarise(entries, snapshots.now);
  if (now.inconsistent || now.returnPct === null || now.marketValuePkr === null) return null;
  if (!(now.grams > 0)) return null;

  const before = snapshots.before ? summarise(entries, snapshots.before).returnPct : null;

  let week: number | null = null;
  if (snapshots.weekAgo) {
    const then = summarise(entries, snapshots.weekAgo).marketValuePkr;
    if (then !== null && then > 0) week = ((now.marketValuePkr - then) / then) * 100;
  }

  return { now: now.returnPct, before, week };
}

export type Lang = "en" | "ur";

/**
 * A percentage the way the notification prints it: one decimal, always
 * signed, and a true minus. Rounding that lands on zero prints as 0.0% with
 * no sign, so a customer is never told "−0.0%".
 */
export function percent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "0.0%";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)}%`;
}

/**
 * Percentages only, never rupees. A notification shows on the lock screen and
 * travels through Google to get there; what somebody's gold is worth stays in
 * the app, a tap away. The plan's §6.
 *
 * Isolated with U+2066/U+2069 in Urdu, so a signed figure keeps its sign on
 * the left inside right-to-left text.
 */
function figure(value: number, lang: Lang): string {
  const text = percent(value);
  return lang === "ur" ? `⁦${text}⁩` : text;
}

/** The body both notifications share: over the week if asked, and over cost. */
function standing(position: GoldPosition, lang: Lang): string {
  const over =
    lang === "ur"
      ? `لاگت سے ${figure(position.now, lang)}`
      : `${figure(position.now, lang)} over cost`;
  if (position.week === null) return over;
  const week =
    lang === "ur"
      ? `اس ہفتے ${figure(position.week, lang)}`
      : `${figure(position.week, lang)} this week`;
  return `${week}  ·  ${over}`;
}

export function summariseWeekly(
  position: GoldPosition,
  lang: Lang,
): { title: string; body: string } {
  return {
    title: lang === "ur" ? "آپ کا سونا، اس ہفتے" : "Your gold this week",
    body: standing(position, lang),
  };
}

/**
 * The gain alert. Its body is the same line the weekly summary uses, so on the
 * week's first board a phone that is owed both gets one notification that
 * says both.
 */
export function summariseGain(
  mark: number,
  direction: "up" | "down",
  position: GoldPosition,
  lang: Lang,
): { title: string; body: string } {
  const pct = `${mark}%`;
  const title =
    lang === "ur"
      ? mark === 0
        ? direction === "up"
          ? "آپ کا سونا لاگت پر واپس آ گیا"
          : "آپ کا سونا لاگت سے نیچے آ گیا"
        : direction === "up"
          ? `آپ کا سونا لاگت سے ⁦${pct}⁩ اوپر پہنچ گیا`
          : `آپ کا سونا لاگت سے ⁦${pct}⁩ اوپر سے نیچے آ گیا`
      : mark === 0
        ? direction === "up"
          ? "Your gold is back to what you paid"
          : "Your gold is now under what you paid"
        : direction === "up"
          ? `Your gold is now ${pct} over cost`
          : `Your gold has fallen under ${pct} over cost`;

  return { title, body: standing(position, lang) };
}
