import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { forgetPortfolioLink } from "@/lib/push";

import {
  customerEmail,
  isValidPin,
  normaliseCustomerPhone,
  PIN_LENGTH,
  SignInError,
} from "./customers";
import type { PortfolioEntry } from "./portfolio";
import { type BoardRow, boardDays, SERIES_KARATS } from "./portfolio-analytics";
import type { AuditRow } from "./portfolio-book";
import type { NewEntry } from "./portfolio-entry";
import type { RateSnapshot } from "./rates";

/** The portfolio tables are newer than the generated types, as the ledger's were. */
const untyped = supabase as unknown as SupabaseClient;

/**
 * Signing yourself up for a portfolio, in an address space of its own.
 *
 * My Gold Portfolio is for everybody and not only for the people the shop has
 * written in its book (the owner settled that on 17 December), so there has to
 * be a way in that does not involve walking to the counter. This is it: a
 * mobile number and a six-digit PIN, the same two things the ledger sign-in
 * asks for. The account is opened by the portfolio-signup Edge Function, and
 * signed in to with Supabase Auth like any other.
 *
 * WHY THIS IS NOT customers.ts, and why the domain below is not that one's.
 * The ledger turns a number into <number>@customers.<the shop's domain> and the
 * shop's own server is the only thing that ever creates such an account. If
 * this form created them in the SAME space, a stranger could sign up with a
 * number that is not theirs and sit on the address that number's real owner is
 * later given at the counter -- and then one of two things happens, neither
 * acceptable: the shop's account creation fails for a customer standing in
 * front of it, or, if that code is ever made to reuse an existing Auth user,
 * the squatter is handed somebody else's debt. The ledger exists to stop
 * exactly that, so a self-made account is kept where it cannot reach it. The
 * two spaces never meet and nothing resolves one into the other.
 *
 * WHY THE SERVER OPENS THE ACCOUNT, and not supabase.auth.signUp() from here.
 * The domain below is only this file's choice. With Auth's public sign-up
 * open, anybody calling Auth directly chooses their own address, the ledger's
 * included, and nothing in this file is in the way. So the project's public
 * sign-up must be off, and the account is made by a function that builds
 * the address itself and limits how often it will (supabase/functions/
 * portfolio-signup). That also confirms the account as it is made: Auth would
 * otherwise mail a confirmation link to a domain with no mailbox.
 *
 * WHAT THIS BUYS AND WHAT IT DOES NOT. The number is never verified -- there is
 * no code to a phone, because the shop has already decided against the second
 * WhatsApp number and the business verification that would need. So somebody
 * can sign up with a number they do not own. Nothing of the shop's sits behind
 * such an account: it can reach one portfolio, its own, and no ledger, no
 * balance and nobody else's rows (see the policies in the gold_portfolio
 * migration). The cost of the lie is borne by the liar, who has typed a number
 * they cannot be reached on. That is the whole reason this is acceptable here
 * and would not be in customers.ts.
 *
 * ONE PERSON, TWO ACCOUNTS, which is the real cost of separating the spaces. A
 * customer who already has a ledger sign-in and signs up here as well ends up
 * with two accounts and two portfolios, and sees different gold depending on
 * which one they used. It cannot be prevented from a browser: asking "does this
 * number already have a ledger account?" is the one question the sign-in form
 * must never answer, and a sign-up form that answered it would be the same
 * oracle wearing a different hat. So it is handled rather than prevented -- the
 * sign-up screen says plainly that anybody the shop has given a PIN to should
 * sign in instead, and a single login form tries the ledger address before this
 * one, so a person holding both always lands in the account with money behind
 * it.
 */
export const PORTFOLIO_EMAIL_DOMAIN = "portfolio.almadinajeweller.com";

export function portfolioEmail(normalisedPhone: string): string {
  return `${normalisedPhone}@${PORTFOLIO_EMAIL_DOMAIN}`;
}

/** What both functions below check before they spend a call on the network. */
function credentials(
  phone: string,
  pin: string,
): { phone: string; email: string; password: string } {
  const normalised = normaliseCustomerPhone(phone);
  if (!normalised) throw new SignInError("Mobile number theek nahi lag raha.");
  if (!isValidPin(pin)) throw new SignInError(`PIN ${PIN_LENGTH} hindson ka hona chahiye.`);

  return { phone: normalised, email: portfolioEmail(normalised), password: pin };
}

const TAKEN = "Is number ka account pehle se hai. Sign in karein.";
const TOO_MANY = "Bohat zyada koshishein. Thori dair baad dobara try karein.";

/**
 * The code the sign-up function answered with, read out of the error that
 * supabase-js wraps a non-2xx answer in. Null when there is none to read: the
 * request never arrived, or something other than the function answered.
 */
async function outcomeOf(error: unknown): Promise<string | null> {
  const response = (error as { context?: Response } | null)?.context;
  if (!response || typeof response.json !== "function") return null;

  try {
    const body = (await response.json()) as { code?: unknown };
    return typeof body?.code === "string" ? body.code : null;
  } catch {
    return null;
  }
}

/**
 * Opening an account, and signing in to it.
 *
 * Unlike the sign-in, this one DOES say when the number is already taken. A
 * sign-up form that refuses in the same words whether the PIN was weak or the
 * account exists is a form nobody can get past, and what it would be hiding is
 * only "this number uses the gold tracker" -- not a balance, not a holding, not
 * whether anybody banks here. The ledger's silence is about the shop's
 * customers; this space has none of them in it. The function limits how often
 * any one address can ask.
 *
 * Two steps, because the function only makes the account: it never holds a
 * session to hand back. The sign-in afterwards is the ordinary one, with the
 * same number and PIN, so what works here is exactly what will work next time.
 *
 * Before either, the number and PIN are tried at the ledger address. A shop
 * customer who presses "create an account" already has one -- Mera hisaab's
 * -- and their gold belongs on that same sign-in: a second account under the
 * same number would split the two. If the ledger opens, that is the whole of
 * the sign-up, and "ledger" says so. This tells nobody anything the sign-in
 * does not, since it takes the right PIN to open.
 */
export async function signUpPortfolio(phone: string, pin: string): Promise<"ledger" | "created"> {
  const { phone: normalised, email, password } = credentials(phone, pin);

  const ledger = await supabase.auth.signInWithPassword({
    email: customerEmail(normalised),
    password,
  });
  if (!ledger.error) return "ledger";
  if (/rate limit|too many/i.test(ledger.error.message)) throw new SignInError(TOO_MANY);

  const { error } = await supabase.functions.invoke("portfolio-signup", {
    body: { phone: normalised, pin: password },
  });

  if (error) {
    const outcome = await outcomeOf(error);
    if (outcome === "exists") throw new SignInError(TAKEN);
    if (outcome === "throttled") throw new SignInError(TOO_MANY);
    if (outcome === "busy") {
      throw new SignInError("Abhi bohat log account bana rahe hain. Thori dair baad try karein.");
    }
    throw new SignInError("Account nahi ban saka. Thori dair baad dobara try karein.");
  }

  /*
   * The account exists from here on, so a failure now must not read as "it did
   * not work, try again" -- trying again would be told the number is taken.
   * Sign in is the way forward, with the PIN they have just chosen.
   */
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) {
    throw new SignInError("Account ban gaya hai. Apne number aur PIN se sign in karein.");
  }

  return "created";
}

/**
 * Signing in on the portfolio screen, with whichever sign-in the number has.
 *
 * A ledger customer already has one: the shop's, at the ledger address, and
 * their portfolio hangs off that same sign-in. So the form tries the ledger
 * address first and the portfolio's own second. Somebody with both gets the
 * ledger one, which is the one the shop vouched for in person.
 *
 * Every failure says the same thing, the ledger's rule: on a sign-in form, "no
 * such number" is a way of asking who else uses this.
 */
export async function signInPortfolio(phone: string, pin: string): Promise<void> {
  const { phone: normalised, email, password } = credentials(phone, pin);

  for (const address of [customerEmail(normalised), email]) {
    const { error } = await supabase.auth.signInWithPassword({ email: address, password });
    if (!error) return;
    if (/rate limit|too many/i.test(error.message)) throw new SignInError(TOO_MANY);
  }

  throw new SignInError("Number ya PIN theek nahi.");
}

// ---------------------------------------------------------------------------
// Reading the portfolio
// ---------------------------------------------------------------------------

/** Every column the dashboard reads, named so a new column is a decision. */
const ENTRY_COLUMNS =
  "id, kind, happened_on, weight_g, purity, karat, rate_per_tola_pkr, amount_paid_pkr, " +
  "making_charges_pkr, other_charges_pkr, total_cost_pkr, is_adjustment, counterparty, notes, " +
  "created_at";

const UNREACHABLE = "Dukaan tak nahi pohanch sake. Internet check kar ke dobara try karein.";

export type MyPortfolio = {
  id: string;
  preferredUnit: "g" | "tola";
  /** Oldest first, as the arithmetic in ./portfolio wants them. */
  entries: PortfolioEntry[];
};

/**
 * The signed-in person's portfolio, or null when they have not got one yet.
 *
 * Read and never created here. portfolio_ensure() makes one, and that is for
 * the first entry to call: a screen that only looks must not bring back a
 * portfolio its owner has just deleted.
 *
 * Not kept on the phone, for the reason the ledger is not: a holding from last
 * week shown without comment is a figure somebody acts on. When the database
 * cannot be reached this says so and the screen shows no value at all.
 *
 * Row-level security is what makes this the caller's own portfolio and nobody
 * else's; the query does not have to ask, and could not widen it by asking.
 */
export async function fetchMyPortfolio(): Promise<MyPortfolio | null> {
  const { data: portfolio, error } = await untyped
    .from("gold_portfolios")
    .select("id, preferred_unit")
    .maybeSingle<{ id: string; preferred_unit: string }>();

  if (error) throw new Error(UNREACHABLE);
  if (!portfolio) return null;

  const { data: rows, error: rowsError } = await untyped
    .from("gold_portfolio_transactions")
    .select(ENTRY_COLUMNS)
    .eq("portfolio_id", portfolio.id)
    .order("happened_on", { ascending: true })
    .order("created_at", { ascending: true })
    .returns<PortfolioEntry[]>();

  if (rowsError) throw new Error(UNREACHABLE);

  return {
    id: portfolio.id,
    preferredUnit: portfolio.preferred_unit === "g" ? "g" : "tola",
    entries: rows ?? [],
  };
}

// ---------------------------------------------------------------------------
// Deleting it
// ---------------------------------------------------------------------------

/**
 * What a deletion took away: the whole sign-in, or the portfolio only.
 *
 * The function decides, not this bundle. Somebody who signed up for the
 * portfolio alone loses the sign-in with it; a ledger customer keeps theirs,
 * because it belongs to the shop's book.
 */
/* What the database says when it refuses an entry, in the words the form
 * shows. Everything else, a dropped connection included, is "not saved": the
 * form keeps what was typed, and nothing is queued to be sent later. */
const NOT_SAVED = "Save nahi hua. Internet check kar ke dobara try karein.";
const OVERSELL = "Itna sona aap ke paas nahi hai.";
const FUTURE = "Aane wali tareekh ki entry nahi ho sakti.";
/* An edit or a delete that would leave a later sale bigger than what was
 * bought: the purchase it came out of cannot shrink under it. */
const SOLD_FROM_IT = "Is khareed mein se sona bech chuke hain. Pehle woh bikri theek karein.";
const GONE = "Yeh entry ab maujood nahi.";
const NOT_DELETED = "Delete nahi hua. Internet check kar ke dobara try karein.";

/** Postgres' unique_violation: a row with this id is already in the table. */
const ALREADY_THERE = "23505";

/**
 * File a purchase or a sale.
 *
 * `id` is made by the form when it opens, not here, so that it is the same on
 * every attempt to save the same entry. That is what makes a second tap safe:
 * on a phone with one bar of signal the first request can land and its answer
 * be lost, and the retry is then refused as a duplicate of a row that is
 * already in the book. That refusal is the entry having been saved, and is
 * reported as such. The other race, two different sales that each fit the
 * holding alone, is the holdings trigger's: it locks the portfolio and counts
 * again.
 *
 * `portfolioId` is the one the dashboard loaded. Without one -- the first
 * entry, or after the portfolio was deleted -- portfolio_ensure() opens it.
 * The dashboard never does, so an account that only looks is never given an
 * empty portfolio.
 */
export async function addPortfolioEntry(
  id: string,
  entry: NewEntry,
  portfolioId: string | null,
): Promise<void> {
  let portfolio = portfolioId;

  if (!portfolio) {
    const { data, error } = await untyped.rpc("portfolio_ensure");
    if (error || typeof data !== "string" || !data) throw new Error(NOT_SAVED);
    portfolio = data;
  }

  const { error } = await untyped
    .from("gold_portfolio_transactions")
    .insert({ id, portfolio_id: portfolio, ...entry });

  if (!error || error.code === ALREADY_THERE) return;
  /* Only a new sale can be more than is held; a new purchase never takes
   * gold away. */
  throw new Error(refusal(error.message, "sale") ?? NOT_SAVED);
}

/** The database's refusal, in the words the screen shows, or null when the
 *  refusal is not one this book can explain. */
function refusal(message: string | undefined, kind: NewEntry["kind"] | null): string | null {
  const text = message ?? "";
  if (text.includes("portfolio.oversell")) return kind === "sale" ? OVERSELL : SOLD_FROM_IT;
  if (text.includes("portfolio.future_date")) return FUTURE;
  return null;
}

/**
 * Correct an entry already in the book.
 *
 * Every box is sent again, not only the ones that changed: the form is the
 * whole entry, and a partial update built from what looked different would be
 * one more place for the two to disagree. Saving the same thing twice changes
 * nothing, so a second tap is harmless here without the id trick a new entry
 * needs.
 *
 * The holdings trigger checks the book again whichever way the change goes:
 * a sale raised past what is held, or a purchase cut below what has since
 * been sold out of it, is refused and nothing is written. The audit trigger
 * records the row before and after.
 *
 * `.select("id")` is how an update that matched no row is told apart from
 * one that worked. Row-level security answers a row that is not yours, or no
 * longer exists, with silence rather than an error.
 */
export async function updatePortfolioEntry(id: string, entry: NewEntry): Promise<void> {
  const { data, error } = await untyped
    .from("gold_portfolio_transactions")
    .update(entry)
    .eq("id", id)
    .select("id");

  if (error) throw new Error(refusal(error.message, entry.kind) ?? NOT_SAVED);
  if (!Array.isArray(data) || data.length === 0) throw new Error(GONE);
}

/**
 * Remove an entry from the book.
 *
 * Not lost: the audit trigger keeps the whole row as it was, and the changes
 * screen shows it. Deleting a purchase that a later sale came out of is
 * refused by the holdings trigger, for the reason an edit that shrinks it is.
 *
 * An entry that is already gone counts as deleted. On one bar of signal the
 * first request can land and its answer be lost, and the retry then finds
 * nothing to remove -- which is the thing that was asked for.
 */
export async function deletePortfolioEntry(id: string): Promise<void> {
  const { error } = await untyped.from("gold_portfolio_transactions").delete().eq("id", id);

  if (error) throw new Error(refusal(error.message, null) ?? NOT_DELETED);
}

/** How many changes the changes screen reads at most. */
export const AUDIT_LIMIT = 100;

/**
 * What has been changed in this person's book, newest first.
 *
 * The audit trigger writes it and nothing else can: the API roles hold SELECT
 * on it and no more. Row-level security keeps it to the caller's own
 * portfolio, and the shop's admins are deliberately not given a way to read
 * it. A hundred rows is months of a busy book; the screen says when there may
 * be more.
 */
export async function fetchMyPortfolioAudit(): Promise<AuditRow[]> {
  const { data, error } = await untyped
    .from("gold_portfolio_audit")
    .select("id, transaction_id, action, old_row, new_row, changed_at")
    .order("changed_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(AUDIT_LIMIT)
    .returns<AuditRow[]>();

  if (error) throw new Error(UNREACHABLE);
  return data ?? [];
}

/** PostgREST hands back at most this many rows a request: a year of three
 *  purities is just over it. */
export const BOARD_PAGE = 1000;

/**
 * Every published day of the board's own gold rows, oldest first, for the
 * value chart (./portfolio-analytics).
 *
 * gold_rates is public, so this needs no session. It is read a page at a time
 * until a short page says there is no more: asked for in one request, the
 * history would quietly stop at a thousand rows a year from now.
 */
export async function fetchBoardHistory(): Promise<RateSnapshot[]> {
  const rows: BoardRow[] = [];

  for (let from = 0; ; from += BOARD_PAGE) {
    const { data, error } = await untyped
      .from("gold_rates")
      .select("rate_date, karat, rate_per_gram_pkr, rate_per_tola_pkr")
      .in("karat", [...SERIES_KARATS])
      .order("rate_date", { ascending: true })
      .order("karat", { ascending: true })
      .range(from, from + BOARD_PAGE - 1)
      .returns<BoardRow[]>();

    if (error) throw new Error(UNREACHABLE);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < BOARD_PAGE) break;
  }

  return boardDays(rows);
}

export type DeletedScope = "account" | "portfolio";

/**
 * Deleting the signed-in person's portfolio account, for good.
 *
 * Google Play requires an app that makes accounts to be able to delete them
 * from inside it. The portfolio-delete function does the work with the
 * caller's own session -- no request can name anybody else's account.
 *
 * When the sign-in itself has gone, this phone's session is dropped too, so
 * the phone stops acting as somebody who no longer exists. Auth answers the
 * sign-out with 403 "user not found" (seen live on 17 December), which
 * supabase-js accepts as signed out and clears the session regardless.
 * "local" keeps the request to this phone's session alone.
 */
export async function deletePortfolioAccount(): Promise<DeletedScope> {
  const { data, error } = await supabase.functions.invoke("portfolio-delete", { body: {} });

  if (error) {
    const outcome = await outcomeOf(error);
    if (outcome === "signed_out") {
      throw new SignInError("Dobara sign in kar ke phir delete karein.");
    }
    throw new SignInError("Delete nahi ho saka. Thori dair baad dobara try karein.");
  }

  // The shop's side went with the portfolio (ON DELETE CASCADE). This is the
  // phone's side, so a fresh, empty record is not quietly tied again at launch.
  await forgetPortfolioLink();

  if ((data as { scope?: unknown } | null)?.scope === "account") {
    await supabase.auth.signOut({ scope: "local" });
    return "account";
  }

  return "portfolio";
}
