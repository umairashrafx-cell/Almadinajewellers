import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { SHEET_TOLA_GRAMS } from "@/lib/counter-calc";
import { PHONE, whatsappNumber } from "@/lib/phone";
import { forgetPortfolioLink } from "@/lib/push";

/**
 * A customer's own page of the shop's book.
 *
 * Shared by the website's /account route and the app's Account screen, which is
 * the reason it is here in src/lib rather than beside either one: the app
 * builds against this same source through the `@` alias, so there is one idea
 * of what a balance is and one place a sign-in is checked. Nothing here is
 * admin code — the shop's side of the ledger is in src/lib/admin.ts.
 *
 * HOW SIGNING IN WORKS, and why it looks indirect. The customer types a mobile
 * number and a six-digit PIN. The PIN is a Supabase Auth password, so Auth
 * hashes it, rate-limits the guessing and refuses in the same words whether the
 * number is unknown or the PIN is wrong — which is what stops the sign-in form
 * being a way to find out who banks here. Auth wants an email address, and
 * these customers have none and will never be sent anything, so the number is
 * turned into one at a subdomain that holds no mailbox. The customer never sees
 * it, never types it, and it is not an identifier: customers.auth_user_id is.
 *
 * The owner chose this over a one-time code to the phone, which is stronger but
 * needs a second WhatsApp number and business verification (docs/whatsapp-sender.md),
 * and over signing in with a name and a mobile number, which in Mandi Bahauddin
 * are both public knowledge and would let anyone read a neighbour's debt.
 */

/**
 * customers and customer_transactions are newer than the generated Database
 * type, which the platform regenerates and which must not be hand-edited.
 * Reaching the two new tables through an untyped handle keeps everything else
 * fully typed — the same arrangement src/lib/admin.ts uses for admin_users.
 */
const untyped = supabase as unknown as SupabaseClient;

// ---------------------------------------------------------------------------
// What an entry is
// ---------------------------------------------------------------------------

/**
 * The eleven shapes the counter has. Mirrors the CHECK on customer_transactions.
 *
 * In the order the form offers them, which is money first and then the two
 * metals, because nine entries out of ten at this counter are rupees.
 *
 * READ `purchase` CAREFULLY. It means the SHOP bought, from the customer, and
 * so it is a credit. It used to mean the opposite -- a piece the customer took
 * away -- and the silver-and-sale migration moved it, refusing to run if a
 * single row still carried the old meaning. `sale` is the kind that now holds
 * the side `purchase` used to.
 */
export const LEDGER_KINDS = [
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
] as const;

export type LedgerKind = (typeof LEDGER_KINDS)[number];

/**
 * What each kind does to the balance, said in English and in the words the
 * shop uses.
 *
 * `direction` is here for one job only: telling the person at the counter which
 * way an entry will move the balance before they save it. It is NOT what any
 * total is worked out from — that is signed_amount_pkr, which the database
 * generates. If these two ever disagree the database is right, and the test
 * file pins them against a fixture of real stored signs so they cannot.
 */
export const LEDGER_KIND_INFO: Record<
  LedgerKind,
  { label: string; urdu: string; direction: 1 | -1; moves: MetalOrMoney }
> = {
  sale: { label: "Sale", urdu: "Farokht", direction: 1, moves: "money" },
  /* The shop buying old gold off the customer, so a credit. See LEDGER_KINDS. */
  purchase: { label: "Purchase", urdu: "Dukaan ne khareeda", direction: -1, moves: "money" },
  charge: { label: "Charge", urdu: "Banwai / marammat", direction: 1, moves: "money" },
  /* Kaat: what the shop holds back from the value of gold bought in, for
   * wastage or impurity. Its own kind and not a charge, because a charge is a
   * fee the customer agreed to and this is an adjustment to a valuation. */
  deduction: { label: "Deduction", urdu: "Kaat", direction: 1, moves: "money" },
  payment: { label: "Payment", urdu: "Wasooli", direction: -1, moves: "money" },
  /* Cash the shop handed over, which is the other half of a purchase. Without
   * it a customer paid out in cash keeps their credit forever. */
  payout: { label: "Payout", urdu: "Adaigi", direction: 1, moves: "money" },
  discount: { label: "Discount", urdu: "Riayat", direction: -1, moves: "money" },
  /*
   * The metal kinds carry no money at all: the shop is holding metal, not
   * owing rupees for it. `direction` still reads the same way -- -1 is the
   * shop owing the customer -- so a screen can colour a weight by it without
   * knowing which kind it is looking at.
   */
  gold_in: { label: "Gold in", urdu: "Sona jama", direction: -1, moves: "gold" },
  gold_out: { label: "Gold out", urdu: "Sona wapas", direction: 1, moves: "gold" },
  silver_in: { label: "Silver in", urdu: "Chandi jama", direction: -1, moves: "silver" },
  silver_out: { label: "Silver out", urdu: "Chandi wapas", direction: 1, moves: "silver" },
};

/** What a kind moves. The two metals are separate totals, never one. */
export type Metal = "gold" | "silver";
export type MetalOrMoney = "money" | Metal;

/** The metal a kind moves, or null if it only moves money. */
export function metalOf(kind: LedgerKind): Metal | null {
  const moves = LEDGER_KIND_INFO[kind].moves;
  return moves === "money" ? null : moves;
}

/** How a metal is spoken about, for a screen that has one line to say it in. */
export const METAL_WORDS: Record<Metal, { label: string; urdu: string }> = {
  gold: { label: "Gold", urdu: "Sona" },
  silver: { label: "Silver", urdu: "Chandi" },
};

/** The purities the counter offers for gold. The board’s three, plus the two
 *  the shop sees in old jewellery brought in. Free text in the column, a list
 *  here. */
export const GOLD_PURITIES = ["24K", "23.65K", "22K", "21K", "18K"] as const;

/** And for silver, which is talked about in fineness rather than karat: 999 is
 *  the bar, 925 is sterling, and anything older is just chandi. */
export const SILVER_PURITIES = ["999", "925", "Chandi"] as const;

/** The purities to offer for a kind: silver kinds get the silver list, and
 *  everything else the gold one, because gold is what a money entry at this
 *  counter is almost always about. */
export function puritiesFor(kind: LedgerKind): readonly string[] {
  return metalOf(kind) === "silver" ? SILVER_PURITIES : GOLD_PURITIES;
}

/** Shapes a piece comes in, in the shop’s own words. A list the form offers,
 *  not a rule the database enforces -- see the migration on why.
 *
 *  Repair is in here rather than being a kind of its own: the owner asked for
 *  it in this list, and he is right, because a repair is a shape of job the
 *  shop does to a piece, while the money side of it is already a `charge`. */
export const PIECE_CATEGORIES = [
  "Bangles",
  "Ring",
  "Chain",
  "Set",
  "Tops",
  "Locket",
  "Bracelet",
  "Pathoor",
  "Zewar",
  "Repair",
  "Other",
] as const;

/** True for the four kinds that move a metal balance and no money. */
export function isMetalKind(kind: LedgerKind): boolean {
  return LEDGER_KIND_INFO[kind].moves !== "money";
}

/** True for the two kinds that move the gold balance specifically. */
export function isGoldKind(kind: LedgerKind): boolean {
  return LEDGER_KIND_INFO[kind].moves === "gold";
}

/** And the two that move the silver balance. */
export function isSilverKind(kind: LedgerKind): boolean {
  return LEDGER_KIND_INFO[kind].moves === "silver";
}

/** What a book row is about, which is the picture it carries: a piece of
 *  jewellery (sold, bought in, made or repaired, or the kaat on it), cash
 *  changing hands, or gold or silver held. */
export type LedgerSubject = "piece" | "cash" | "gold" | "silver";

const SUBJECT_OF: Record<LedgerKind, LedgerSubject> = {
  sale: "piece",
  purchase: "piece",
  charge: "piece",
  deduction: "piece",
  payment: "cash",
  payout: "cash",
  discount: "cash",
  gold_in: "gold",
  gold_out: "gold",
  silver_in: "silver",
  silver_out: "silver",
};

export function ledgerSubjectOf(kind: LedgerKind): LedgerSubject {
  return SUBJECT_OF[kind];
}

export function isLedgerKind(value: unknown): value is LedgerKind {
  return typeof value === "string" && (LEDGER_KINDS as readonly string[]).includes(value);
}

/** Which way a kind moves what the customer owes. +1 owes more, -1 owes less. */
export function directionOf(kind: LedgerKind): 1 | -1 {
  return LEDGER_KIND_INFO[kind].direction;
}

/**
 * One line of the book, as the database hands it over.
 *
 * The numeric columns are typed `number | string` because that is honestly what
 * can arrive: PostgREST serialises numeric as a JSON number, but a client or a
 * proxy that preserves numeric precision as text is a legitimate configuration
 * and would quietly turn every amount into NaN if this claimed otherwise.
 */
export type LedgerEntry = {
  id: string;
  kind: LedgerKind;
  amount_pkr: number | string;
  signed_amount_pkr: number | string;
  happened_on: string;
  description: string | null;
  /* What the gold was. Null on an entry that is only money, and on every
   * entry filed before these columns existed. */
  gold_category: string | null;
  purity: string | null;
  weight_g: number | string | null;
  /* Signed by the database, and zero on anything but gold_in and gold_out --
   * a weight on a sale describes the piece, it does not move the gold
   * balance, and a silver weight does not touch this at all. The migration
   * explains why that matters. */
  signed_weight_g: number | string | null;
  /* The same figure for silver. Exactly one of these two can be non-zero on
   * any row, because exactly one metal is what a kind is about. */
  signed_silver_g: number | string | null;
};

export type CustomerRecord = {
  id: string;
  name: string;
  phone: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// The arithmetic
// ---------------------------------------------------------------------------

/**
 * A rupee amount as whole paisa, or null if it is not an amount at all.
 *
 * Rupees are added as integers because adding them as rupees does not work:
 * 0.1 + 0.2 is not 0.3 in binary floating point, and a ledger is nothing but
 * repeated addition. At this shop's magnitudes — a bridal set is six figures,
 * the schema caps an entry at ten crore — paisa stay exact integers in a
 * double with twenty orders of magnitude to spare.
 */
export function toPaisa(amount: number | string): number | null {
  let rupees: number;

  if (typeof amount === "string") {
    /*
     * The blank is checked before the conversion, because Number("") is 0 and
     * Number("  ") is 0. Left to Number alone, a missing amount would become a
     * zero-rupee entry inside a balance that still looked perfectly correct —
     * which is the one failure this whole module is arranged to avoid.
     */
    const text = amount.trim();
    if (text === "") return null;
    rupees = Number(text);
  } else {
    rupees = amount;
  }

  if (typeof rupees !== "number" || !Number.isFinite(rupees)) return null;
  return Math.round(rupees * 100);
}

/**
 * What the customer owes, from the entries and nothing else.
 *
 * Positive means they owe the shop; negative means the shop is holding their
 * money. There is no stored balance to compare this against, by design.
 *
 * NaN if any entry's amount cannot be read, rather than that entry being
 * skipped. A total quietly missing a purchase is the worst answer available
 * here — it is wrong and it looks right — so an unreadable ledger reports
 * itself as unreadable and the screens print a dash instead of a figure.
 */
export function balanceOf(entries: ReadonlyArray<Pick<LedgerEntry, "signed_amount_pkr">>): number {
  let paisa = 0;

  for (const entry of entries) {
    const value = toPaisa(entry.signed_amount_pkr);
    if (value === null) return Number.NaN;
    paisa += value;
  }

  return paisa / 100;
}

/**
 * The totals under the balance: what has been bought, and what has been paid.
 *
 * Two figures rather than four, because "kitna liya, kitna diya" is the
 * question customers actually ask. Charges count as taken and discounts as
 * given, which is what their directions already say.
 */
export function ledgerTotals(entries: ReadonlyArray<Pick<LedgerEntry, "kind" | "amount_pkr">>): {
  owedAdded: number;
  owedCleared: number;
} {
  let added = 0;
  let cleared = 0;
  let broken = false;

  for (const entry of entries) {
    const value = toPaisa(entry.amount_pkr);
    if (value === null) {
      broken = true;
      continue;
    }
    if (directionOf(entry.kind) === 1) added += value;
    else cleared += value;
  }

  if (broken) return { owedAdded: Number.NaN, owedCleared: Number.NaN };
  return { owedAdded: added / 100, owedCleared: cleared / 100 };
}

/**
 * A rupee figure for a ledger: grouped, signed only when it is a credit, and
 * carrying paisa only when there are any.
 *
 * Not formatPKR from site.ts, which is for prices. A price is never negative
 * and never has paisa; a balance can be both, and "Rs. -1500" read off a phone
 * behind the counter is a figure somebody will misread as owed.
 */
export function formatLedgerPKR(amount: number): string {
  if (!Number.isFinite(amount)) return "—";

  const whole = Math.abs(amount);
  const hasPaisa = Math.round(whole * 100) % 100 !== 0;

  return `Rs. ${whole.toLocaleString("en-US", {
    minimumFractionDigits: hasPaisa ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Gold as whole milligrams, or null if it is not a weight at all.
 *
 * The same discipline toPaisa applies to money, for the same reason: a gold
 * balance is repeated addition, and 0.1 + 0.2 is not 0.3 in a double. The
 * column is numeric(10,3), so a milligram is the smallest thing that can
 * arrive and integers hold it exactly.
 */
export function toMilligrams(weight: number | string | null): number | null {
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

/**
 * The metal the shop is holding, in grams, from the entries and nothing else.
 *
 * Positive means the shop holds metal that belongs to the customer; negative
 * means they have taken more back than they left, which should not happen and
 * is worth seeing if it does rather than clamping to zero.
 *
 * A null weight is zero, not a failure -- every entry filed before these
 * columns existed has one, and so does every money entry, and so does every
 * gold entry when the column being summed is the silver one. That is different
 * from balanceOf, which refuses an unreadable amount: there, a missing figure
 * means a lost sale; here, it means the entry was never about this metal.
 * An unreadable weight on an entry that claims to have one is still NaN.
 */
function metalBalanceOf(
  entries: ReadonlyArray<
    Partial<Record<"signed_weight_g" | "signed_silver_g", number | string | null>>
  >,
  column: "signed_weight_g" | "signed_silver_g",
): number {
  let mg = 0;

  for (const entry of entries) {
    const raw = entry[column];
    if (raw === null || raw === undefined) continue;
    const value = toMilligrams(raw);
    if (value === null) return Number.NaN;
    mg += value;
  }

  return mg / 1000;
}

/** The gold the shop is holding for this customer, in grams. */
export function goldBalanceOf(
  entries: ReadonlyArray<Pick<LedgerEntry, "signed_weight_g">>,
): number {
  return metalBalanceOf(entries, "signed_weight_g");
}

/** And the silver, which is a separate total and never mixed into the gold. */
export function silverBalanceOf(
  entries: ReadonlyArray<Pick<LedgerEntry, "signed_silver_g">>,
): number {
  return metalBalanceOf(entries, "signed_silver_g");
}

/** Whichever of the two a caller asks for, when it is working metal-agnostically. */
export function balanceOfMetal(
  entries: ReadonlyArray<Pick<LedgerEntry, "signed_weight_g" | "signed_silver_g">>,
  metal: Metal,
): number {
  return metalBalanceOf(entries, metal === "gold" ? "signed_weight_g" : "signed_silver_g");
}

/** Grams to tola, on the constant the shop's own sheet uses. See
 *  counter-calc.ts: a figure that disagrees with the sheet is not trusted. */
export function gramsToTola(grams: number): number {
  return grams / SHEET_TOLA_GRAMS;
}

/**
 * A weight as the shop says it: tola first, grams after.
 *
 * Tola leads because that is the unit spoken across the counter, and grams
 * follow because that is what the scale showed and what any argument will be
 * settled by. Three decimals on the tola is about a tenth of a gram.
 *
 * The same for both metals: silver is weighed on the same scale and sold by
 * the same tola, it is only cheaper.
 */
export function formatGoldWeight(grams: number): string {
  if (!Number.isFinite(grams)) return "\u2014";

  const abs = Math.abs(grams);
  const tola = gramsToTola(abs);
  return `${tola.toFixed(3)} tola \u00b7 ${abs.toFixed(3)} g`;
}

/** Just the tola, for a headline that has no room for both. */
export function formatTola(grams: number): string {
  if (!Number.isFinite(grams)) return "\u2014";
  return `${Math.abs(gramsToTola(grams)).toFixed(3)} tola`;
}

/**
 * Just the grams, as the scale showed them. The customer's book reads in grams:
 * the owner asked for it, and grams are what any question is settled by.
 */
export function formatLedgerGrams(grams: number): string {
  if (!Number.isFinite(grams)) return "—";
  return `${Math.abs(grams).toFixed(3)} g`;
}

/** Grams first, the tola after: the customer's own screen, where both fit. */
export function formatGramsAndTola(grams: number): string {
  if (!Number.isFinite(grams)) return "—";
  const abs = Math.abs(grams);
  return `${abs.toFixed(3)} g · ${gramsToTola(abs).toFixed(3)} tola`;
}

/**
 * What a gold balance means. "held" is the shop holding the customer's gold.
 *
 * The threshold is a tenth of a gram rather than half a unit: gold is worth
 * roughly thirty thousand rupees a gram, so "near enough nothing" has to be a
 * much smaller number here than it is for rupees.
 */
/**
 * The sign an entry carries on a customer's own statement.
 *
 * Money and metal are read from the same side - the customer's - which is why
 * a metal row's sign is the opposite of its money direction: `gold_in` lowers
 * what the shop is owed in rupees and raises the metal it is holding for them,
 * so on a statement it is a plus. This lives here, once, because the WhatsApp
 * message and the statement picture must never sign the same entry
 * differently.
 */
export function entrySign(entry: Pick<LedgerEntry, "kind">): "+" | "-" {
  const owed = directionOf(entry.kind) === 1;
  return (isMetalKind(entry.kind) ? !owed : owed) ? "+" : "-";
}

export type GoldStanding = "held" | "over" | "none" | "unknown";

/**
 * What a metal balance means. "held" is the shop holding the customer’s metal.
 *
 * The threshold is per metal and not a single number, because "near enough
 * nothing" is a question about value. A tenth of a gram of gold is a few
 * thousand rupees, so that is where gold’s line sits; a tenth of a gram of
 * silver is small change, and a scale that reads to a milligram will leave
 * dust like that behind on any ledger, so silver’s line is a whole gram.
 */
export function metalStandingOf(grams: number, metal: Metal): GoldStanding {
  if (!Number.isFinite(grams)) return "unknown";
  if (Math.abs(grams) < (metal === "gold" ? 0.1 : 1)) return "none";
  return grams > 0 ? "held" : "over";
}

export function goldStandingOf(grams: number): GoldStanding {
  return metalStandingOf(grams, "gold");
}

export function silverStandingOf(grams: number): GoldStanding {
  return metalStandingOf(grams, "silver");
}

/**
 * What a balance means, in words, so a screen never has to guess from a sign.
 *
 * Zero is its own case and not "owes nothing": a cleared account is the thing
 * a customer most wants to be told plainly.
 */
export type BalanceStanding = "owes" | "credit" | "clear" | "unknown";

export function standingOf(balance: number): BalanceStanding {
  if (!Number.isFinite(balance)) return "unknown";
  // Within a rupee is clear. A balance of 0.004 is rounding, not a debt.
  if (Math.abs(balance) < 0.5) return "clear";
  return balance > 0 ? "owes" : "credit";
}

// ---------------------------------------------------------------------------
// Signing in
// ---------------------------------------------------------------------------

/**
 * Six digits.
 *
 * Six and not four because Supabase Auth's own minimum password length is six,
 * and because a four-digit PIN is ten thousand guesses. Six is a million, which
 * against Auth's rate limiting on the token endpoint is not a route in.
 */
export const PIN_LENGTH = 6;

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/**
 * A typed mobile number as the ledger stores it, or null if it is not one.
 *
 * PHONE and whatsappNumber are the shop's existing pair, and the invariant
 * src/lib/phone.test.ts pins — every number PHONE accepts, whatsappNumber
 * places in Pakistan — is exactly what makes this usable as a key. The
 * validator has to run first: whatsappNumber is not a validator and handed
 * something foreign would return nonsense.
 */
export function normaliseCustomerPhone(input: string): string | null {
  const typed = input.trim();
  if (!PHONE.test(typed)) return null;

  const normalised = whatsappNumber(typed);
  return /^92\d{9,12}$/.test(normalised) ? normalised : null;
}

/**
 * The address Supabase Auth files this customer under.
 *
 * A subdomain of the shop's own domain, which has no mailbox and no MX record,
 * so nothing is ever delivered anywhere. A real domain rather than .invalid
 * because Auth's address validation is the one thing standing between a
 * customer and their ledger, and a reserved TLD is the kind of thing a provider
 * tightens up on a Tuesday.
 *
 * Changing this string orphans every account created before it changed.
 */
export const CUSTOMER_EMAIL_DOMAIN = "customers.almadinajeweller.com";

export function customerEmail(normalisedPhone: string): string {
  return `${normalisedPhone}@${CUSTOMER_EMAIL_DOMAIN}`;
}

/** What went wrong signing in, in words a customer can act on. */
export class SignInError extends Error {}

/**
 * Signing in with a mobile number and a PIN.
 *
 * Every failure says the same thing on purpose. "No such number" would turn
 * this form into a way of asking the shop whether a given person has an
 * account, which is the one question the login screen must not answer.
 */
export async function signInCustomer(phone: string, pin: string): Promise<void> {
  const normalised = normaliseCustomerPhone(phone);
  if (!normalised) throw new SignInError("Mobile number theek nahi lag raha.");

  const { error } = await supabase.auth.signInWithPassword({
    email: customerEmail(normalised),
    password: pin,
  });

  if (!error) return;

  if (/rate limit|too many/i.test(error.message)) {
    throw new SignInError("Bohat zyada koshishein. Thori dair baad dobara try karein.");
  }

  throw new SignInError("Number ya PIN theek nahi. Dukaan se tasdeeq karwa lein.");
}

/**
 * Signing out, which also unties this phone from the gold record first: the
 * next person to sign in here must not be told about this person's gold.
 * forgetPortfolioLink never throws, and is nothing outside the app.
 */
export async function signOutCustomer(): Promise<void> {
  await forgetPortfolioLink();
  await supabase.auth.signOut();
}

/**
 * Changing the PIN.
 *
 * Goes straight to Auth, needs no help from the shop, and is why the counter
 * handing over a PIN out loud is acceptable: the customer can make it theirs
 * the first time they open the app.
 */
export async function changePin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new SignInError(`PIN ${PIN_LENGTH} hindson ka hona chahiye.`);

  const { error } = await supabase.auth.updateUser({ password: pin });
  if (error) throw new SignInError(error.message);
}

// ---------------------------------------------------------------------------
// Reading the book
// ---------------------------------------------------------------------------

/**
 * Who is signed in, as the ledger knows them — or null.
 *
 * Null covers three cases and does not distinguish them, because no screen
 * needs to: nobody signed in, an administrator signed in (who has no ledger),
 * and a session whose customer row has been archived.
 *
 * Asked for by the session's own user, which is not a permission check: that
 * is row-level security's job. But the policy lets the shop's sign-in read
 * every customer, for the panel's sake, so without this an administrator was
 * handed the first customer in the table as their own.
 */
export async function fetchMyCustomer(userId: string): Promise<CustomerRecord | null> {
  const { data, error } = await untyped
    .from("customers")
    .select("id, name, phone, created_at")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as CustomerRecord | null) ?? null;
}

/**
 * The customer's entries, newest day first.
 *
 * The filter is not what keeps one customer out of another's book: the policy
 * on this table does that, and must stay. It is here because the same policy
 * admits an administrator to every row, and a page that asked for "whatever I
 * may see" added all the shop's customers together under one name.
 */
export async function fetchMyLedger(customerId: string): Promise<LedgerEntry[]> {
  const { data, error } = await untyped
    .from("customer_transactions")
    .select(
      "id, kind, amount_pkr, signed_amount_pkr, happened_on, description, gold_category, purity, weight_g, signed_weight_g, signed_silver_g",
    )
    .eq("customer_id", customerId)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as LedgerEntry[];
}

/**
 * Whether a note is one the entry form wrote on its own (see entryNote in
 * entry-pricing.ts) -- "Polish …", "Kaat …" or
 * "Rate …" with nothing typed before it -- rather than words a person chose.
 *
 * The statement names each row by its note, cut to fit a narrow column, and
 * "Polish 2 g/t…" would name a sale by its polish. Where this says yes, the
 * statement names the row by its piece instead.
 */
export function isWorkingNote(description: string | null | undefined): boolean {
  return description != null && /^(Polish|Kaat|Rate) /.test(description);
}

/**
 * What a statement calls an entry: the note a person typed, else the piece's
 * category, else the kind's own word.
 */
export function statementWhat(
  entry: { description: string | null; gold_category: string | null },
  kindWord: string,
): string {
  if (entry.description && !isWorkingNote(entry.description)) return entry.description;
  if (isWorkingNote(entry.description) && entry.gold_category) return entry.gold_category;
  return kindWord;
}

/**
 * What leads the customer's screen: the money, or the metal.
 *
 * The money, whenever any is owed either way, because that is what somebody
 * opens the screen to learn. But a customer whose rupees are square and whose
 * gold sits at the shop would otherwise open it to a large "Rs 0" with the gold
 * in small print underneath, so then the metal is the headline and the rupees
 * drop to the smaller line. An unreadable balance stays on the money, where
 * the screen says so.
 */
export type AccountHeadline =
  | { lead: "money" }
  | { lead: "metal"; metals: Array<{ metal: Metal; grams: number; standing: "held" | "over" }> };

export function accountHeadline(
  balance: number,
  metals: ReadonlyArray<{ metal: Metal; grams: number }>,
): AccountHeadline {
  if (standingOf(balance) !== "clear") return { lead: "money" };
  const shown = metals.flatMap(({ metal, grams }) => {
    const standing = metalStandingOf(grams, metal);
    return standing === "held" || standing === "over" ? [{ metal, grams, standing }] : [];
  });
  return shown.length > 0 ? { lead: "metal", metals: shown } : { lead: "money" };
}

/** One of the three equal parts of the balance card. */
export type AccountPart = "money" | Metal;

/**
 * The balance card's three equal parts, always the same three: the rupees,
 * the sona and the chandi. Each is its own figure, side by side, so none of
 * them reads as a conversion of another. The headline decides only the order:
 * whatever leads goes first.
 */
export function accountParts(headline: AccountHeadline): AccountPart[] {
  if (headline.lead === "money") return ["money", "gold", "silver"];
  const leading = headline.metals.map(({ metal }) => metal);
  const rest = (["gold", "silver"] as const).filter((metal) => !leading.includes(metal));
  return [...leading, ...rest, "money"];
}

/**
 * The three lines of a row in the customer's own book: what it was, the piece
 * and the day, and the working (polish or kaat, and the rate) when the counter
 * filed one.
 *
 * The piece leads. A note the entry form wrote -- "Polish 2 g/tola · Rate ...",
 * or an older one that is only "Rate 513000" -- is how the figure was reached,
 * not what the entry was, so it goes underneath and the category takes the
 * title. Stored notes are read as they are; none is rewritten.
 *
 * The words are passed in so the website (Roman Urdu) and the app (Roman Urdu
 * or Urdu script) lay a row out by the same rule in their own language.
 */
export function bookRowText(
  entry: Pick<LedgerEntry, "kind" | "description" | "gold_category" | "purity" | "weight_g">,
  words: {
    kind: string;
    day: string;
    piece: (value: string) => string;
    weight: (grams: number) => string;
  },
): { title: string; detail: string; note: string | null } {
  const working = isWorkingNote(entry.description);
  const category = entry.gold_category ? words.piece(entry.gold_category) : null;
  const title = working
    ? (category ?? words.kind)
    : entry.description?.trim()
      ? entry.description.trim()
      : words.kind;
  const weight = entry.weight_g === null ? null : Number(entry.weight_g);
  const detail = [
    words.day,
    title === words.kind ? null : words.kind,
    category && title !== category ? category : null,
    entry.purity ? words.piece(entry.purity) : null,
    !isMetalKind(entry.kind) && weight !== null && Number.isFinite(weight) && weight > 0
      ? words.weight(weight)
      : null,
  ].filter((part): part is string => Boolean(part));
  return {
    title,
    detail: detail.join(" \u00b7 "),
    note: working ? (entry.description?.trim() ?? null) : null,
  };
}
