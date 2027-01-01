import { dateLocale, fill, ltr, type Lang } from "@/lib/i18n";
import { SHARED } from "@/lib/strings/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/**
 * gold_rates.updated_at is newer than the generated Database type, which the
 * platform regenerates and which must not be hand-edited. Reading that one
 * column through an untyped handle keeps the rest of this module typed, and
 * RateRow below restores the shape the query actually returns.
 */
const untyped = supabase as unknown as SupabaseClient;

type RateRow = {
  rate_date: string;
  karat: string;
  rate_per_gram_pkr: number;
  rate_per_tola_pkr: number;
  created_at: string;
  /** Absent on rows written before the column was added. */
  updated_at?: string | null;
};

/** 1 tola = 11.6638 g. Older buyers still price in tola. */
export const TOLA_IN_GRAMS = 11.6638;

/**
 * Rates are quoted to the nearest hundred rupee.
 *
 * A derived rate lands on figures like 442,354 and 411,492, which is not how a
 * rate is spoken or written on a board. To the nearest rather than down, which
 * is how the shop writes the board by hand: 442,354 becomes 442,400, not
 * 442,300.
 *
 * It applies to every rate the shop publishes, derived or typed, so the board
 * and the arithmetic behind it can never disagree.
 */
export function roundRateToHundred(perTola: number): number {
  return Math.round(perTola / 100) * 100;
}

/**
 * The gold the shop trades, in the order the board shows it.
 *
 * 21K and 18K are gone. They were never rates the shop quoted — they were
 * derived from 24K to fill a table — and the board a customer reads should be
 * the one behind the counter.
 */
export const GOLD_KARATS = ["24K", "23.65K", "22K"] as const;

/**
 * The rate board, as the shop names it.
 *
 * Customers here ask for a piece, for pathor, for jewellery — not for a karat.
 * The purity is what settles an argument, so it is printed small beside the
 * name rather than instead of it.
 */
/**
 * The buying row the shop publishes: what it pays for 20K gold. Every other
 * purity is bought at its own rate, less kaat -- see buyingRateFor.
 *
 * Deliberately not on the board: that board is what the shop sells at, and a
 * buying rate sitting in the same table would read as a fifth thing on offer.
 * It belongs on the page about selling to us, which is where it is shown.
 */
export const BUY_KARAT = "20K";

export const RATE_BOARD = [
  { karat: "24K", name: "Piece", mark: "24k" },
  { karat: "23.65K", name: "Pathor", mark: "23.65k" },
  { karat: "22K", name: "Jewellery", mark: "22k" },
  { karat: "999", name: "Silver", mark: "999.0" },
] as const;

export type MetalRate = {
  /** "22K" for gold, "925" for sterling silver. */
  karat: string;
  perGram: number;
  perTola: number;
};

export type RateSnapshot = {
  /** ISO date the rates were set, e.g. "2026-08-18". */
  date: string;
  /**
   * When the day's rates were actually published, from the newest row's
   * created_at. rate_date is only a date, so on a day the rate is revised it
   * cannot show that anything changed — this is what makes "updated at 2:15pm"
   * meaningful to someone checking whether they are looking at the morning
   * figure or an updated one. Absent when the rates came from the fallback.
   */
  publishedAt?: string;
  rates: MetalRate[];
};

/**
 * Last-resort figures used only if the gold_rates query fails, so the homepage
 * rate band never renders empty. These are NOT the live rates — update the
 * gold_rates table, never this list.
 */
export const FALLBACK_SNAPSHOT: RateSnapshot = {
  date: "",
  // The board's three gold rows. 21K and 18K are gone from here too: a
  // fallback that quotes rates the shop no longer publishes would put figures
  // on the page that nobody stands behind.
  rates: [
    { karat: "24K", perGram: 38581, perTola: 450000 },
    { karat: "23.65K", perGram: 38018, perTola: 443437 },
    { karat: "22K", perGram: 35366, perTola: 412500 },
  ],
};

/**
 * Loads the most recent day's rates. The table holds one row per karat per day,
 * so this pulls the latest handful and keeps the rows sharing the newest date —
 * cheaper than a max(rate_date) subquery for a table this small.
 */
const RATE_COLUMNS = "rate_date, karat, rate_per_gram_pkr, rate_per_tola_pkr, created_at";

/**
 * Reads the rate rows, preferring updated_at but tolerating its absence.
 *
 * Postgrest rejects the whole select when one column is unknown, so asking for
 * updated_at before its migration has run would take down the rate band, the
 * rate page and every live price at once. Retrying without it decouples this
 * deploy from that migration entirely — the stamp is simply less precise until
 * the column exists.
 */
async function selectRateRows(): Promise<RateRow[]> {
  const withUpdated = await untyped
    .from("gold_rates")
    .select(`${RATE_COLUMNS}, updated_at`)
    .order("rate_date", { ascending: false })
    .limit(24);

  if (!withUpdated.error) return (withUpdated.data ?? []) as RateRow[];

  const { data, error } = await untyped
    .from("gold_rates")
    .select(RATE_COLUMNS)
    .order("rate_date", { ascending: false })
    .limit(24);

  if (error) throw new Error(error.message);
  return (data ?? []) as RateRow[];
}

export async function fetchRateSnapshot(): Promise<RateSnapshot> {
  const rows = await selectRateRows();
  if (rows.length === 0) throw new Error("No gold rates have been published yet.");

  const latest = rows[0]!.rate_date;
  const today = rows.filter((r) => r.rate_date === latest);

  /*
   * Timed from the gold rows only.
   *
   * Silver is stored in this same table but is never shown on the rate table or
   * the homepage band, and it is often saved separately from the gold figures.
   * Taking the newest row across all karats therefore stamped a gold table with
   * the moment silver happened to be touched — on 21 August that read "3:16 pm"
   * for rates the shop actually set at 12:12.
   *
   * Within the gold rows the newest wins: publishing again during the day
   * upserts each karat, so the latest created_at is when the shop last revised
   * the figures a visitor is looking at.
   */
  const goldKarats: readonly string[] = GOLD_KARATS;
  const publishedAt = today
    .filter((r) => goldKarats.includes(r.karat))
    // updated_at moves every time a rate is republished; created_at only ever
    // records the day's first save, so a corrected rate would keep claiming the
    // morning's time. Falls back for rows written before that column existed.
    .map((r) => r.updated_at ?? r.created_at)
    .filter(Boolean)
    .sort()
    .at(-1);

  return {
    date: latest,
    ...(publishedAt ? { publishedAt } : {}),
    rates: today.map((r) => ({
      karat: r.karat,
      perGram: r.rate_per_gram_pkr,
      perTola: r.rate_per_tola_pkr,
    })),
  };
}

/**
 * Recent published days, newest first, for the rate history table.
 * Returns one snapshot per date. Only the gold karats are carried through.
 */
export async function fetchRateHistory(days = 10): Promise<RateSnapshot[]> {
  const { data, error } = await supabase
    .from("gold_rates")
    .select("rate_date, karat, rate_per_gram_pkr, rate_per_tola_pkr")
    .order("rate_date", { ascending: false })
    // Five metal rows per day at most, so this covers the requested window.
    .limit(days * 5);

  if (error) throw new Error(error.message);

  const byDate = new Map<string, MetalRate[]>();
  for (const row of data ?? []) {
    if (!byDate.has(row.rate_date)) byDate.set(row.rate_date, []);
    byDate.get(row.rate_date)!.push({
      karat: row.karat,
      perGram: row.rate_per_gram_pkr,
      perTola: row.rate_per_tola_pkr,
    });
  }

  return [...byDate.entries()].slice(0, days).map(([date, rates]) => ({ date, rates }));
}

/** One published day's rate for a single karat. */
export type RatePoint = { date: string; perTola: number };

/**
 * One karat's rate over a window of days, newest first.
 *
 * Separate from `fetchRateHistory` because that one asks for `days * 5` rows
 * on the assumption of five metal rows a day. That holds for most days and is
 * short for the handful carrying six or seven, so the number of days it hands
 * back is close to what was asked for rather than equal to it. That is fine
 * for a table somebody reads a few rows of, and not fine for a chart that
 * names its own window: plotting eighty days under a label saying ninety is
 * worse than plotting fewer and saying so. Narrowing to one karat in the query
 * makes the row count exact rather than estimated.
 */
export async function fetchKaratSeries(karat: string, days = 90): Promise<RatePoint[]> {
  const { data, error } = await supabase
    .from("gold_rates")
    .select("rate_date, rate_per_tola_pkr")
    .eq("karat", karat)
    .order("rate_date", { ascending: false })
    .limit(days);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({ date: row.rate_date, perTola: row.rate_per_tola_pkr }));
}

/** Gold rows only, in 24K → 18K order, for the public rate table. */
export function goldOnly(snapshot: RateSnapshot): MetalRate[] {
  return GOLD_KARATS.map((k) => snapshot.rates.find((r) => r.karat === k)).filter(
    (r): r is MetalRate => Boolean(r),
  );
}

/**
 * The board's rows, each with whatever rate has been published for it.
 *
 * A row with no rate yet keeps its place and reports undefined, so silver
 * shows an em dash on the board rather than vanishing from it — an absent row
 * reads as "we do not deal in this", which is the wrong message.
 */
export function rateBoard(
  snapshot: RateSnapshot | undefined,
): { name: string; mark: string; karat: string; rate: MetalRate | undefined }[] {
  return RATE_BOARD.map((row) => ({
    name: row.name,
    mark: row.mark,
    karat: row.karat,
    rate: snapshot?.rates.find((r) => r.karat === row.karat),
  }));
}

/** One row of the board, shaped for display. */
export type RateCardData = {
  /** Stable key, the karat, so React and the icon map agree on identity. */
  karat: string;
  /** "Gold Piece", "Silver" — what the counter calls it. */
  label: string;
  purity: string;
  perTola: number;
  perGram: number;
};

/**
 * The board as cards, ready to render.
 *
 * The presentation layer gets numbers and finished labels and nothing else:
 * which metals appear, in what order, and what each is called all live in
 * RATE_BOARD, and the figures come from whatever the shop last published
 * through the admin. Adding a metal to the board adds a card, with no
 * component to edit.
 *
 * Rows the shop has not published are dropped rather than shown empty — a card
 * reading "—" invites the reader to wonder whether the shop forgot.
 */
export function rateCards(snapshot: RateSnapshot | undefined): RateCardData[] {
  return RATE_BOARD.flatMap((row) => {
    const rate = snapshot?.rates.find((r) => r.karat === row.karat);
    if (!rate) return [];

    return [
      {
        karat: row.karat,
        // Silver is silver; everything else on this board is a kind of gold.
        label: row.name === "Silver" ? "Silver" : `Gold ${row.name}`,
        purity: row.mark,
        perTola: rate.perTola,
        perGram: rate.perGram,
      },
    ];
  });
}

export function rateFor(snapshot: RateSnapshot | undefined, karat: string): MetalRate | undefined {
  return snapshot?.rates.find((r) => r.karat === karat);
}

/**
 * Per-gram is always derived from per-tola, never typed, so the two can never
 * disagree. Kept here rather than beside the admin that publishes rates, so a
 * public page deriving a figure does it exactly the way the published ones were.
 */
export function perGramFromTola(perTola: number): number {
  return Math.round(perTola / TOLA_IN_GRAMS);
}

/**
 * A rate somebody typed, per tola, as the same pair the board publishes.
 * Nothing when it is too small for a gram of it to come to a rupee.
 */
export function typedRate(karat: string, perTola: number): MetalRate | undefined {
  const perGram = perGramFromTola(perTola);
  return perGram > 0 ? { karat, perTola, perGram } : undefined;
}

/** The unit a customer typed a weight in. */
export type WeightUnit = "g" | "tola";

/**
 * What a weight of metal is worth at a rate.
 *
 * Shared by the rate page's calculator and the sell page's, so the two can
 * never price the same ten grams differently.
 */
export function metalValue(amount: number, unit: WeightUnit, rate: MetalRate) {
  const grams = unit === "g" ? amount : amount * TOLA_IN_GRAMS;
  return {
    grams,
    tolas: grams / TOLA_IN_GRAMS,
    // Priced off the rate for the unit the customer typed in. Going via
    // per-gram for a tola input would land a rupee or two off the published
    // per-tola figure, and that is exactly the arithmetic buyers check.
    value: Math.round(unit === "tola" ? amount * rate.perTola : grams * rate.perGram),
  };
}

/**
 * How much gold a sum of money buys at a rate: metalValue asked backwards.
 *
 * Each unit is worked from its own rate, for metalValue's own reason, so the
 * price of one tola comes back as one tola, and the pair reads the same
 * whichever unit the customer has picked. To the nearest thousandth.
 */
export function goldForCash(cash: number, rate: MetalRate) {
  const thousandth = (weight: number) => Math.round(weight * 1000) / 1000;
  return {
    grams: thousandth(cash / rate.perGram),
    tolas: thousandth(cash / rate.perTola),
  };
}

/**
 * The purities a seller can pick in the sell-page calculator.
 *
 * These describe the customer's piece, not rates the shop publishes, which is
 * why 21K and 18K appear here after leaving the board. Plenty of older
 * jewellery in this market is 21K, and someone holding it has to be able to
 * say so.
 */
export const SELL_PURITIES = ["24K", "22K", "21K", "20K", "18K"] as const;
export type SellPurity = (typeof SELL_PURITIES)[number];

/**
 * Accept a karat label only when it names a real, measurable gold purity.
 *
 * The rate calculator has preset buttons, but a hallmark can also read 19.5K
 * or another in-between value. Keeping this validation beside the rate maths
 * means a malformed value can never become an invented quote just because a
 * future screen calls buyingRateFor or sellingRateFor directly.
 */
function normaliseGoldPurity(purity: string): { karat: string; value: number } | undefined {
  const match = /^(\d+(?:\.\d+)?)K$/i.exec(purity.trim());
  if (!match?.[1]) return undefined;

  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0 || value > 24) return undefined;

  // The canonical form lets 23.650K use the published 23.65K row rather than
  // being re-derived from Pathor with a rounding difference.
  return { karat: `${value}K`, value };
}

/**
 * The rate for gold of a given purity, valued at its actual purity.
 *
 * Every rate the shop publishes is returned as published: the board's own rows
 * — 24K piece, 23.65K pathor, 22K jewellery — and BUY_KARAT, the 20K buying
 * row, which is published with them and only kept off the board. Those are
 * prices the shop set, and none of them is re-derived.
 *
 * Everything else — 21K, 18K, and any hallmark a customer brings in — is the
 * **pathor** rate in proportion to its gold content, rounded to the nearest
 * hundred per tola. Pathor rather than the piece rate because that is the
 * basis the shop's own jewellery price is built on: pathor x 11/12 lands on
 * the published 22K. A hallmark the preset buttons do not list, 19.5K say, is
 * priced by that same rule; a label that is not a gold purity at all, like
 * silver's 999 or a 25K that cannot exist, is refused rather than priced.
 *
 * This used to derive 20K as well, on the stated grounds that "the published
 * 20K row is derived the same way in the admin, so this agrees with it". The
 * admin's derive button does do that — but it is a button, not the rule, and
 * the published history says the shop mostly types these rows by hand: across
 * 102 published days the 20K row matches that derivation on 16 of them, and in
 * September 2026 it sat about Rs 5,500 a tola away, having been worked from
 * the piece rate instead. A published figure is not a formula's output; it is
 * what the shop stood behind that morning.
 *
 * Nothing is returned for the fallback snapshot. Its figures exist so a rate
 * band never renders empty; an estimate built on them would quote a customer
 * a price nobody set.
 */
export function buyingRateFor(
  snapshot: RateSnapshot | undefined,
  purity: string,
): MetalRate | undefined {
  if (!snapshot?.date) return undefined;

  const selected = normaliseGoldPurity(purity);
  if (!selected) return undefined;

  /*
   * The board's rows, and the buying row with them.
   *
   * BUY_KARAT is published every morning alongside the board — it is simply
   * kept off it, because a buying rate shown among four selling rates reads as
   * a fifth thing on offer. It is still a figure the shop set, and on THIS
   * side of the counter it is the figure for 20K gold.
   *
   * It was not in this test, so asking this function for 20K re-derived it
   * from pathor and disagreed with the row the shop had typed. Across the
   * published history that reaches Rs 5,700 a tola, because the shop types
   * these rows by hand and in September was deriving the buying row from the piece rate rather than from pathor. Either way the
   * published figure is the one the shop stands behind, and a quote that
   * differs from the card beside it is a quote the customer has already caught.
   *
   * Deliberately only here. `sellingRateFor` must go on deriving 20K: there is
   * no published 20K SELLING rate, and handing it this row would quote a buyer
   * the price the shop pays rather than the price it charges — which is a far
   * worse error than the hundred rupees this fixes.
   */
  const onBoard =
    selected.karat === BUY_KARAT || RATE_BOARD.some((row) => row.karat === selected.karat);

  if (onBoard) {
    const published = rateFor(snapshot, selected.karat);
    if (published) return { ...published, karat: selected.karat };
  }

  const base = rateFor(snapshot, "23.65K") ?? rateFor(snapshot, "24K");
  if (!base) return undefined;

  const perTola = roundRateToHundred((base.perTola * selected.value) / 24);
  return { karat: selected.karat, perTola, perGram: perGramFromTola(perTola) };
}

/** The purities a buyer can price in the gold rate page's calculator. */
export const BUY_PURITIES = ["24K", "23.65K", "22K", "21K", "20K", "18K"] as const;
export type BuyPurity = (typeof BUY_PURITIES)[number];

/**
 * The rate a buyer pays for gold of a given purity.
 *
 * The board's own rows — 24K piece, 23.65K pathor, 22K jewellery — are
 * returned exactly as published; those are prices the shop set, not figures to
 * be derived.
 *
 * 21K, 20K, 18K and any other hallmark a customer brings in have no published
 * rate, and are worked from **pathor** rather than from the piece rate: that
 * is the shop's own arithmetic, since 23.65 x 22/24 lands on the published
 * jewellery rate to the hundred. Scaling the piece rate instead would quote a
 * customer more than the shop's own 22K implies. Rounded to the nearest
 * hundred per tola, as the admin rounds.
 *
 * Nothing is returned for the fallback snapshot, for the same reason as
 * buyingRateFor.
 */
export function sellingRateFor(
  snapshot: RateSnapshot | undefined,
  purity: string,
): MetalRate | undefined {
  if (!snapshot?.date) return undefined;

  const selected = normaliseGoldPurity(purity);
  if (!selected) return undefined;

  if (boardSells(purity)) {
    return rateFor(snapshot, selected.karat);
  }

  // Pathor is the basis; the piece rate stands in only if pathor is unpublished.
  const base = rateFor(snapshot, "23.65K") ?? rateFor(snapshot, "24K");
  if (!base) return undefined;

  const perTola = roundRateToHundred((base.perTola * selected.value) / 24);
  return { karat: selected.karat, perTola, perGram: perGramFromTola(perTola) };
}

/**
 * Whether the board sells this purity at a rate of its own, which
 * sellingRateFor then returns as published, or whether it is worked out from
 * pathor -- an estimate, however exact the arithmetic.
 *
 * Asked about the purity and not about the snapshot: 20K has a published row
 * every day, but that row is what the shop pays (BUY_KARAT), so a published
 * 20K figure does not make a 20K selling rate anything but derived.
 */
export function boardSells(purity: string): boolean {
  const selected = normaliseGoldPurity(purity);
  return Boolean(selected && RATE_BOARD.some((row) => row.karat === selected.karat));
}

/**
 * The shop's own clock. Pinned rather than left to the runtime for two reasons:
 * the server renders in UTC and the browser in the visitor's zone, and an
 * unpinned format would differ between them and trip a hydration mismatch; and
 * a rate published at 10am in Mandi Bahauddin should read as 10am to a customer
 * in London, because it describes when the shop set the price.
 */
const SHOP_TIME_ZONE = "Asia/Karachi";

/**
 * The publish moment as its two displayed parts, in the shop's clock:
 * "21 August 2026" and "2:15 pm". Undefined if the timestamp is unreadable.
 *
 * Kept apart so a message that puts the date and the time on separate lines
 * shows exactly what the page does, rather than formatting them a second way.
 */
export function rateStampParts(
  iso: string,
  lang: Lang = "en",
): { date: string; time: string } | undefined {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return undefined;

  return {
    date: at.toLocaleDateString(dateLocale(lang), {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: SHOP_TIME_ZONE,
    }),
    /*
     * hourCycle, not hour12. `hour12: true` only asks for a twelve-hour clock
     * and leaves the engine to choose which one, and with en-GB Android's
     * WebView chooses the one that runs 0 to 11: a board published at 12:27
     * went out as "0:27 pm", on screen and on every shared picture. Desktop
     * Chrome and Node choose 1 to 12, which is why no test or preview ever
     * showed it. "h12" names the clock a person reads: 12:27 pm, 12:15 am.
     */
    time: at.toLocaleTimeString(dateLocale(lang), {
      hour: "numeric",
      minute: "2-digit",
      hourCycle: "h12",
      timeZone: SHOP_TIME_ZONE,
    }),
  };
}

/** "21 August 2026 at 2:15 pm PKT" — the moment the day's rates were published. */
export function formatRateTimestamp(iso: string, lang: Lang = "en"): string {
  const parts = rateStampParts(iso, lang);
  if (!parts) return "";

  // Labelled, because a bare time on a page read from Dubai, London or Toronto
  // invites the reader to assume it is their own.
  // The time isolated left-to-right: "4:28 PM" set loose in Urdu reads "PM 4:28".
  if (lang === "ur") return fill(SHARED["rate.at"][1], { ...parts, time: ltr(parts.time) });
  return `${parts.date} at ${parts.time} PKT`;
}

/**
 * Whichever is more precise: the publish timestamp when we have it, the plain
 * date when we do not.
 */
export function formatRateStamp(snapshot: RateSnapshot, lang: Lang = "en"): string {
  if (snapshot.publishedAt) {
    const stamp = formatRateTimestamp(snapshot.publishedAt, lang);
    if (stamp) return stamp;
  }
  return formatRateDate(snapshot.date, lang);
}

/** Today's date in the shop's calendar, as "2026-11-02". */
function shopToday(now: Date): string {
  // en-CA formats as YYYY-MM-DD, which is the shape rate_date is stored in.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * How many days old the published board is, counted in the shop's calendar.
 *
 * Whole days between dates rather than elapsed hours, because that is how the
 * question is actually asked: a rate set at 6pm yesterday and read at 9am
 * today is yesterday's rate, not a fifteen-hour-old one.
 *
 * Both dates are parsed at UTC noon so that no timezone can roll either of
 * them onto the wrong day — the same guard formatRateDate uses.
 *
 * Undefined when there is no date to measure: the fallback snapshot carries
 * none, and an age invented for figures nobody published would be worse than
 * no age at all.
 */
export function rateAgeDays(
  snapshot: RateSnapshot | undefined,
  now: Date = new Date(),
): number | undefined {
  if (!snapshot?.date) return undefined;

  const set = Date.parse(`${snapshot.date}T12:00:00Z`);
  const today = Date.parse(`${shopToday(now)}T12:00:00Z`);
  if (Number.isNaN(set) || Number.isNaN(today)) return undefined;

  // Never negative. A rate dated ahead of today means a clock disagrees
  // somewhere, and "set in -1 days" helps nobody.
  return Math.max(0, Math.round((today - set) / 86_400_000));
}

/**
 * The line to show when the board is not today's, and nothing when it is.
 *
 * Every price on this site is rebuilt from this board, so a customer reading
 * an old one is reading old prices without being told. The shop does not
 * publish every single day — it is shut on Fridays, and the morning's figures
 * go up when the counter opens — so this says what is true rather than
 * raising an alarm: the board was set then, and today's is not up yet.
 *
 * This is a different thing from the app's "kept on this phone", which means
 * the device could not reach the network. Here the network answered; this is
 * the newest board there is.
 */
export function rateAgeNote(
  snapshot: RateSnapshot | undefined,
  now: Date = new Date(),
  lang: Lang = "en",
): string | undefined {
  const days = rateAgeDays(snapshot, now);
  if (!days) return undefined;

  if (lang === "ur") {
    return days === 1
      ? SHARED["rate.setYesterday"][1]
      : fill(SHARED["rate.setDaysAgo"][1], { days });
  }

  const when = days === 1 ? "yesterday" : `${days} days ago`;
  return `Set ${when}. Today's rate is not up yet — please confirm before ordering.`;
}

/** "18 August 2026" from an ISO date string. */
export function formatRateDate(iso: string, lang: Lang = "en"): string {
  if (!iso) return "";
  // Parsed as UTC noon so a timezone shift can't roll the date back a day.
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(dateLocale(lang), {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
