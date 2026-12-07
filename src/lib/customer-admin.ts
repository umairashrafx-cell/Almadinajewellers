import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { SITE } from "@/lib/site";
import {
  LEDGER_KINDS,
  LEDGER_KIND_INFO,
  PIN_LENGTH,
  SILVER_PURITIES,
  directionOf,
  isMetalKind,
  isValidPin,
  normaliseCustomerPhone,
  type LedgerEntry,
  type LedgerKind,
} from "@/lib/customers";

/**
 * The shop's side of the customer ledger — the Customers tab of /admin.
 *
 * Kept apart from src/lib/customers.ts because that file is also built into the
 * Android app, and nothing in here belongs on a customer's phone. The split is
 * the same one src/lib/appointments.ts makes: one file per feature, admin reads
 * and writes included, rather than everything in admin.ts.
 *
 * Every read and write here goes through the ordinary publishable key with the
 * signed-in administrator's session attached. There is no service-role key in
 * this bundle. The writes succeed only because the policies in the
 * customer_ledger migration admit rows passing public.is_admin(), so the
 * database is what enforces who may write the book — not this file, and not the
 * fact that these screens live behind the admin gate.
 *
 * The two exceptions are creating a sign-in and resetting a PIN, which need the
 * Auth admin API and therefore the service-role key. Those go to the
 * customer-accounts Edge Function, which holds the key and checks is_admin()
 * itself before using it.
 */

/**
 * customers, customer_transactions and customer_balances are newer than the
 * generated Database type, which the platform regenerates and must not be
 * hand-edited.
 */
const untyped = supabase as unknown as SupabaseClient;

export type CustomerBalance = {
  customer_id: string;
  name: string;
  phone: string;
  has_sign_in: boolean;
  archived_at: string | null;
  created_at: string;
  balance_pkr: number | string;
  gold_g: number | string;
  silver_g: number | string;
  entries: number;
  last_entry_on: string | null;
};

export type AdminLedgerEntry = LedgerEntry & { created_at: string };

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/**
 * Everybody, with their balance, from the view.
 *
 * The view rather than the two tables because the shop's list needs one total
 * per customer and fetching every entry of every ledger to add them up in the
 * browser is the version of this that stops working at two hundred customers.
 */
export async function fetchCustomerBalances(): Promise<CustomerBalance[]> {
  const { data, error } = await untyped
    .from("customer_balances")
    .select(
      "customer_id, name, phone, has_sign_in, archived_at, created_at, balance_pkr, gold_g, silver_g, entries, last_entry_on",
    )
    .order("name", { ascending: true });

  if (error) throw readable(error, "Could not load the customers");
  return (data ?? []) as CustomerBalance[];
}

/** One customer's entries, newest first. */
export async function fetchCustomerLedger(customerId: string): Promise<AdminLedgerEntry[]> {
  const { data, error } = await untyped
    .from("customer_transactions")
    .select(
      "id, kind, amount_pkr, signed_amount_pkr, happened_on, description, created_at, gold_category, purity, weight_g, signed_weight_g, signed_silver_g",
    )
    .eq("customer_id", customerId)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw readable(error, "Could not load this ledger");
  return (data ?? []) as AdminLedgerEntry[];
}

// ---------------------------------------------------------------------------
// Writing the book
// ---------------------------------------------------------------------------

export type NewEntry = {
  customerId: string;
  kind: LedgerKind;
  amountPkr: number;
  happenedOn: string;
  description: string;
  /* What the metal was. Blank and null are the common case: most entries at
   * this counter are cash. */
  goldCategory: string;
  purity: string;
  weightG: number | null;
  /* The extra boxes the sale and purchase forms offer. Each one filled files
   * its OWN row, and `entryRows` below is where that happens. */
  extras?: EntryExtras;
  /**
   * The piece was sold but did not leave the shop.
   *
   * It happens at this counter every week: a customer buys and asks the shop
   * to keep the gold -- for a wedding later in the year, or because they would
   * rather not carry it home. The money side is an ordinary sale, so they owe
   * for it; the metal side is that the shop is now holding gold that belongs
   * to somebody else, which is exactly what `gold_in` is for. Filed as its own
   * row, so the weight lands in the gold total and the rupees in the money
   * one -- the two never share a column, and the customer's own screen shows
   * both.
   */
  keepsMetal?: boolean;
};

/**
 * The boxes beside a sale or a purchase, in rupees. Null or zero means the box
 * was left alone, which is the usual case.
 *
 * They are boxes on a form and not columns on a row on purpose. A sale of
 * Rs 100,000 with Rs 5,000 off and Rs 20,000 paid in cash is three facts, and
 * a book that stores them as three numbers in one row has to be TOLD how to
 * add them up -- by every screen, every statement and every future query,
 * each of which can get it wrong differently. Filed as three rows with three
 * kinds, the database's own signed column adds them up and the arithmetic is
 * the same everywhere, including in SQL nobody has written yet.
 *
 * Polish and kaat are not here. They used to be rupee boxes; they are now
 * grams per tola that change the weight the rate is applied to, so they are
 * part of the sale's or the purchase's own amount -- see entry-pricing.ts.
 */
export type EntryExtras = {
  /** Banwai / marammat: making or repair, on a sale. Files a `charge`. */
  chargePkr?: number | null;
  /** Riayat, on a sale. Files a `discount`. */
  discountPkr?: number | null;
  /** Cash that crossed the counter at the same time, either way. */
  cashPkr?: number | null;
};

/** A row as the table wants it. Exported for the test, which checks the signs
 *  of a whole sale without needing a database. */
export type EntryRow = {
  customer_id: string;
  kind: LedgerKind;
  amount_pkr: number;
  happened_on: string;
  description: string | null;
  gold_category: string | null;
  purity: string | null;
  weight_g: number | null;
};

/** Two decimal places, because the column has two and 1500.005 would be
 *  rounded by the database rather than by the person who typed it. */
function rupees(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function positive(amount: number | null | undefined): number | null {
  if (amount === null || amount === undefined) return null;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return rupees(amount);
}

function trimmed(text: string): string | null {
  const value = text.trim();
  return value === "" ? null : value;
}

/**
 * The kinds the entry form offers for a NEW entry.
 *
 * `charge`, `deduction` and `discount` are not among them: they live inside
 * the sale and the purchase now, as the banwai and discount boxes and the kaat
 * in grams. They stay legal kinds, and every row already filed with one stays
 * in the book, on the statement, on the card and in the PDF exactly as it was
 * -- customers have history, and a kind that stopped being offered is not a
 * kind that stopped existing. Nothing here may be used to decide what can be
 * READ; LEDGER_KINDS is still the list for that.
 */
export const RETIRED_FROM_FORM: readonly LedgerKind[] = ["charge", "deduction", "discount"];

export const OFFERED_KINDS: readonly LedgerKind[] = LEDGER_KINDS.filter(
  (kind) => !RETIRED_FROM_FORM.includes(kind),
);

/**
 * Every row one filled-in form becomes.
 *
 * The parent row first, then one row per extra box that carries money. WHICH
 * KIND an extra becomes depends on the parent, because a box points one way on
 * one side of the counter and would point the other way on the other:
 *
 *   on a sale      banwai   -> `charge`   (they owe more)
 *                  discount -> `discount` (they owe less)
 *                  cash     -> `payment`  (they owe less)
 *   on a purchase  cash     -> `payout`   (the shop handed cash over)
 *
 * A purchase has no discount box. Its concession is the kaat, which comes off
 * the weight before the rate and so is already inside the purchase's amount.
 *
 * A sale with no amount of its own but a banwai is a repair: the customer
 * brought a piece in and is paying for the work. There is no sale to file, so
 * no zero-rupee sale row is invented -- the database would refuse it, and it
 * would read as a sale that never happened -- and the piece's description,
 * category and weight go on the charge row instead.
 *
 * The other extras carry no category, purity or weight. The piece is described
 * once, on the row that is about the piece; repeating it would print the same
 * weight three times down a statement and invite somebody to sum the column.
 */
export function entryRows(entry: NewEntry): EntryRow[] {
  const metal = isMetalKind(entry.kind);
  const weight = entry.weightG;
  const hasWeight = weight !== null && Number.isFinite(weight) && weight > 0;

  const parent: EntryRow = {
    customer_id: entry.customerId,
    kind: entry.kind,
    /* A metal kind carries no money at all: the shop is holding metal, not
     * owing rupees for it. */
    amount_pkr: metal ? 0 : rupees(entry.amountPkr),
    happened_on: entry.happenedOn,
    description: trimmed(entry.description),
    gold_category: trimmed(entry.goldCategory),
    purity: trimmed(entry.purity),
    /* Three decimals, matching numeric(10,3): the scale reads to a milligram
     * and anything finer is the browser’s floating point, not the weighing. */
    weight_g: hasWeight ? Math.round(weight * 1000) / 1000 : null,
  };

  if (entry.kind !== "sale" && entry.kind !== "purchase") return [parent];

  const sale = entry.kind === "sale";
  const extras = entry.extras ?? {};
  const rows: EntryRow[] = [];

  const add = (amount: number | null, kind: LedgerKind, note: string) => {
    if (amount === null) return;
    rows.push({
      customer_id: entry.customerId,
      kind,
      amount_pkr: amount,
      happened_on: entry.happenedOn,
      description: note,
      gold_category: null,
      purity: null,
      weight_g: null,
    });
  };

  const banwai = sale ? positive(extras.chargePkr) : null;
  const repairOnly = sale && positive(entry.amountPkr) === null && banwai !== null;

  if (repairOnly) {
    /* The work is the entry, so it carries the piece. */
    rows.push({
      ...parent,
      kind: "charge",
      amount_pkr: banwai,
      description: parent.description ?? "Banwai / marammat",
    });
  } else {
    rows.push(parent);
    /* The work before the concession, so a statement reads the way the counter
     * works it out: what it came to, then what came off. */
    add(banwai, "charge", "Banwai / marammat");
  }

  if (sale) add(positive(extras.discountPkr), "discount", "Riayat");
  add(positive(extras.cashPkr), sale ? "payment" : "payout", sale ? "Cash" : "Cash diya");

  /*
   * Sold, paid for or owed for, and left here. The weight goes in a second
   * time, on a metal row, and that is not double counting: signed_weight_g is
   * zero on every kind but the four metal ones, so the sale's own weight never
   * reaches a metal total. Without this row the book says the customer took a
   * piece away that is in fact in the shop's safe.
   *
   * Last, after the cash, because that is the order it happens in: the piece
   * is priced, the money is settled, and then it is put away.
   */
  if (sale && entry.keepsMetal && hasWeight) {
    rows.push({
      ...parent,
      kind: keptKindFor(parent.purity),
      amount_pkr: 0,
      description: "Dukaan ke paas jama",
    });
  }

  return rows;
}

/**
 * The kind a kept piece is filed under, from its purity.
 *
 * A sale is offered the gold purities, so this is `gold_in` almost every time
 * -- but the metal has to follow the piece and not the usual case. Exported
 * because the form says on screen which row the tick will file, and a screen
 * that works that out for itself is a screen that can be made to disagree with
 * what is saved.
 */
export function keptKindFor(purity: string | null): LedgerKind {
  if (purity !== null && (SILVER_PURITIES as readonly string[]).includes(purity)) {
    return "silver_in";
  }
  return "gold_in";
}

/**
 * Whether a money entry has something to file: an amount of its own, or -- on
 * a sale -- a banwai for a repair with no sale attached. The form and
 * recordEntry ask the same question through this, so the button cannot accept
 * what the save will refuse.
 */
export function hasMoney(entry: Pick<NewEntry, "kind" | "amountPkr" | "extras">): boolean {
  if (positive(entry.amountPkr) !== null) return true;
  return entry.kind === "sale" && positive(entry.extras?.chargePkr) !== null;
}

export async function recordEntry(entry: NewEntry): Promise<void> {
  const metal = isMetalKind(entry.kind);
  const weight = entry.weightG;
  const hasWeight = weight !== null && Number.isFinite(weight) && weight > 0;

  /*
   * A metal kind carries metal, every other kind carries money. Checked here
   * as well as in the database because the database’s message for a failed
   * CHECK is not something to show somebody at a counter.
   */
  if (metal) {
    if (!hasWeight) throw new Error("Please give a weight above zero.");
  } else if (!hasMoney(entry)) {
    throw new Error("Please give an amount above zero.");
  }

  const { data: session } = await supabase.auth.getSession();
  const created_by = session.session?.user.id ?? null;

  /*
   * One insert for every row, so a sale and its cash never half-land. A
   * PostgREST insert of an array is a single statement, and a single statement
   * is a transaction: if the CHECK rejects the polish row, the sale does not
   * appear either, and the person at the counter files it again rather than
   * finding out next month that half of it is there.
   */
  const rows = entryRows(entry).map((row) => ({ ...row, created_by }));

  const { error } = await untyped.from("customer_transactions").insert(rows);

  if (error) throw readable(error, "Could not save that entry");
}

/** One extra box: what it is called, and the kind of row it files. */
export type ExtraBox = { key: keyof EntryExtras; label: string; files: LedgerKind };

/** The extra boxes on this kind, in the order the form shows them, or an empty
 *  list where there are none. Here rather than in the form so the words and the
 *  kinds they file under are decided in one place. */
export function extraBoxesFor(kind: LedgerKind): readonly ExtraBox[] {
  if (kind === "sale") {
    return [
      { key: "chargePkr", label: "Banwai / marammat (Rs)", files: "charge" },
      { key: "discountPkr", label: "Discount (Rs)", files: "discount" },
      { key: "cashPkr", label: "Cash received (Rs)", files: "payment" },
    ];
  }

  if (kind === "purchase") {
    return [{ key: "cashPkr", label: "Cash given (Rs)", files: "payout" }];
  }

  return [];
}

/**
 * Which way this whole form will move the balance, in rupees, before it is
 * saved.
 *
 * Worked out from `entryRows` and `directionOf` rather than from the boxes,
 * so the figure under the form is produced by the same code that files the
 * rows. A readout computed a second way is a readout that will one day
 * disagree with the book, and the person reading it is about to tell a
 * customer a number out loud.
 */
export function netEffectOf(entry: NewEntry): number {
  let paisa = 0;

  for (const row of entryRows(entry)) {
    if (!Number.isFinite(row.amount_pkr)) return Number.NaN;
    paisa += directionOf(row.kind) * Math.round(row.amount_pkr * 100);
  }

  return paisa / 100;
}

/** "Files a Discount row", for the hint under an extra box. */
export function filesAs(kind: LedgerKind): string {
  const info = LEDGER_KIND_INFO[kind];
  return `${info.label} \u00b7 ${info.urdu}`;
}

/**
 * Removing an entry filed by mistake.
 *
 * Deliberately a real delete rather than a flag. The shop will mistype an
 * amount at a busy counter, and a balance that silently includes a struck-out
 * entry is worse than one that does not — the customer is standing there
 * reading it. created_by is what says who filed each entry.
 */
export async function deleteEntry(id: string): Promise<void> {
  const { error } = await untyped.from("customer_transactions").delete().eq("id", id);
  if (error) throw readable(error, "Could not remove that entry");
}

/**
 * Removing a customer and everything filed under them.
 *
 * Closing an account (setCustomerArchived) is what the shop usually wants: the
 * history stays and the row goes quiet. This is for the other case -- a
 * duplicate, a number typed wrong, somebody added by mistake -- where the
 * account should never have existed and leaving it archived only clutters the
 * list.
 *
 * It goes through the Edge Function rather than deleting the row from here,
 * even though the policy would allow the row to go: the sign-in lives in Auth,
 * which no browser key can touch. A customers row deleted on its own leaves an
 * Auth user behind under that mobile number, and the next attempt to add the
 * number back fails on the sign-in that is already there -- which is the one
 * failure the create path already has to warn about. The function holds the
 * service-role key and removes both. The entries go with the customer through
 * ON DELETE CASCADE on customer_transactions.
 */
export async function deleteCustomer(customerId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("customer-accounts", {
    body: { action: "delete", customer_id: customerId },
  });

  if (error) throw await functionError(error, "Could not remove that customer");
}

export async function setCustomerArchived(customerId: string, archived: boolean): Promise<void> {
  const { error } = await untyped
    .from("customers")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", customerId);

  if (error) throw readable(error, "Could not change that account");
}

export async function setCustomerNote(customerId: string, note: string): Promise<void> {
  const { error } = await untyped
    .from("customers")
    .update({ note: note.trim() === "" ? null : note.trim() })
    .eq("id", customerId);

  if (error) throw readable(error, "Could not save that note");
}

// ---------------------------------------------------------------------------
// Sign-ins, through the function that holds the key
// ---------------------------------------------------------------------------

/**
 * A PIN to read out at the counter.
 *
 * From crypto.getRandomValues rather than Math.random, and rejection-sampled
 * rather than taken modulo a million, so every PIN is equally likely. That
 * matters more here than it looks: this is the only secret in the feature, and
 * a generator that favours some values narrows the guessing.
 *
 * Suggested, not imposed — the person at the counter can type their own, and
 * the customer can change it afterwards.
 */
export function suggestPin(): string {
  const limit = 10 ** PIN_LENGTH;
  /* The largest multiple of `limit` a uint32 can hold; anything above it is
   * drawn again rather than folded back in. */
  const ceiling = Math.floor(0x1_0000_0000 / limit) * limit;

  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0] as number;
  } while (value >= ceiling);

  return String(value % limit).padStart(PIN_LENGTH, "0");
}

export type CreatedCustomer = { id: string; name: string; phone: string; created_at: string };

/**
 * A new customer, with a sign-in they can use before they leave the shop.
 *
 * The number is normalised here rather than in the function so that what the
 * screen shows back is what was stored, and so a number the shop's own
 * validator refuses never reaches the network.
 */
export async function createCustomer(input: {
  name: string;
  phone: string;
  pin: string;
}): Promise<CreatedCustomer> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Please give the customer's name.");

  const phone = normaliseCustomerPhone(input.phone);
  if (!phone) throw new Error("That mobile number does not look right.");

  if (!isValidPin(input.pin)) throw new Error(`The PIN must be ${PIN_LENGTH} digits.`);

  const { data, error } = await supabase.functions.invoke("customer-accounts", {
    body: { action: "create", name, phone, pin: input.pin },
  });

  if (error) throw await functionError(error, "Could not add that customer");

  const customer = (data as { customer?: CreatedCustomer } | null)?.customer;
  if (!customer) throw new Error("The customer was not created.");
  return customer;
}

/** A forgotten PIN, replaced at the counter. */
export async function resetCustomerPin(customerId: string, pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error(`The PIN must be ${PIN_LENGTH} digits.`);

  const { error } = await supabase.functions.invoke("customer-accounts", {
    body: { action: "set-pin", customer_id: customerId, pin },
  });

  if (error) throw await functionError(error, "Could not set the PIN");
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * The function's own message rather than "Edge Function returned a non-2xx
 * status code", which is what supabase-js reports and which tells the shop
 * nothing. The real reason — the number is already taken, the PIN is the wrong
 * length — is in the response body.
 */
async function functionError(error: unknown, context: string): Promise<Error> {
  const response = (error as { context?: Response } | null)?.context;

  if (response && typeof response.json === "function") {
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) return new Error(body.error);
    } catch {
      /* Not JSON. Fall through to the generic message. */
    }
  }

  return new Error(`${context}: ${error instanceof Error ? error.message : "unknown error"}`);
}

/** The same translation admin.ts makes, for the errors this screen can cause. */
function readable(error: { code?: string; message: string }, context: string): Error {
  if (error.code === "42501" || /row-level security/i.test(error.message)) {
    return new Error(
      "This account is not allowed to make that change. Sign out and back in, and check it is listed as an administrator.",
    );
  }

  if (error.code === "23505") {
    return new Error("That mobile number already has an account.");
  }

  if (/customer_transactions_limits/i.test(error.message)) {
    return new Error("Check the amount and the date — the database refused those.");
  }

  if (/customers_guard_link/i.test(error.message)) {
    return new Error("A customer's sign-in cannot be moved from here.");
  }

  return new Error(`${context}: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Handing the sign-in over
// ---------------------------------------------------------------------------

/**
 * The welcome message, and the link that opens it addressed to the customer.
 *
 * Here rather than in lib/share.ts with the rate and piece messages, even
 * though it is a WhatsApp message, because share.ts is built into the Android
 * app and this text is the shop's side of the counter: it hands over a PIN.
 * The rule at the top of this file is the reason, and it is worth keeping.
 *
 * WHY THIS IS A LINK AND NOT A SEND. The shop cannot send WhatsApp messages by
 * itself, and docs/whatsapp-sender.md is the costing that says why: the Cloud
 * API takes exclusive ownership of whatever number it registers, and the shop's
 * number is in daily manual use, so an automatic sender means a second number,
 * business verification and a platform fee. That document's own conclusion is
 * that the shop should go on sending by hand from a prepared link. This is that
 * link, with the message already written -- one tap at the counter, sent from
 * the shop's own WhatsApp, costing nothing.
 */

/** Opens WhatsApp addressed to one customer, message ready, nothing sent. */
export function customerWhatsAppLink(normalisedPhone: string, message: string): string {
  return `https://wa.me/${normalisedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * What a customer is told when their account is opened.
 *
 * The PIN is in it. That is a real trade-off and worth being clear about: it
 * puts a credential in a chat log on two phones. It is in it anyway because the
 * shop already reads the PIN out at the counter, because a welcome message
 * without it tells the customer nothing they can act on, and because the last
 * line asks them to change it -- which they can do themselves, from the app,
 * without the shop.
 */
export function welcomeMessage(input: { name: string; phone: string; pin: string }): string {
  return [
    `*${SITE.name}*`,
    "",
    `Assalam o Alaikum ${input.name},`,
    "",
    "Aap ka hisaab account khul gaya hai. Ab aap apna liya diya, baqaya aur jama sona chandi khud dekh sakte hain.",
    "",
    "```",
    `Number : +${input.phone}`,
    `PIN    : ${input.pin}`,
    "```",
    "",
    `App: ${SITE.playStore}`,
    `Website: ${SITE.origin}/account`,
    "",
    "PIN kisi ko na batayein. App main \u201cPIN badlein\u201d se apna PIN khud badal sakte hain.",
    "",
    "Koi sawal ho to isi number par message karein.",
  ].join("\n");
}

/**
 * The same, for a PIN the shop has had to replace.
 *
 * Short on purpose: somebody who has lost their PIN already knows what the
 * account is and does not need the welcome again.
 */
export function newPinMessage(input: { name: string; phone: string; pin: string }): string {
  return [
    `*${SITE.name}*`,
    "",
    `${input.name}, aap ka naya PIN:`,
    "",
    "```",
    `Number : +${input.phone}`,
    `PIN    : ${input.pin}`,
    "```",
    "",
    "Purana PIN ab kaam nahi karega. Naya PIN kisi ko na batayein \u2014 app main khud bhi badal sakte hain.",
  ].join("\n");
}
