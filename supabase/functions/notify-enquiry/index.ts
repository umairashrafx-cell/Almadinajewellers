/**
 * Notifies the shop when a customer submits something — and the customers
 * when the shop publishes its rates, changes them, or adds new pieces.
 *
 * Runs as a Supabase Edge Function (Deno), invoked by AFTER INSERT triggers on
 * public.enquiries, public.orders and public.custom_orders, by the statement
 * triggers on public.gold_rates, and by the one on public.products.
 * Provider-agnostic: it sends to whichever channels are configured through
 * environment variables, and does nothing if none are.
 *
 * The rates and the new pieces are the cases that travel in the other
 * direction: nothing is sent to the shop, and the notification goes out
 * through Firebase to the phones in public.push_devices that asked for that
 * kind — each phone chooses in the app's Settings screen, and the choice is a
 * column on its row. A phone can also hold a rate target, a 24K or 22K figure
 * per tola, and is told on the save that carries the rate across it, whatever
 * else it asked for. It lives here rather than in a second function because it
 * is the same trigger plumbing, the same URL and the same shared secret — one
 * notifier to deploy, one secret to keep.
 *
 *   FCM_SERVICE_ACCOUNT_JSON  The service account file from the Firebase
 *                             project, as one secret. Without it the rate
 *                             notification is skipped and everything else
 *                             carries on.
 *
 *   NOTIFY_WEBHOOK_URL  POST the submission as JSON. Works with Zapier, Make,
 *                       n8n, a WhatsApp Cloud API relay, or anything that takes
 *                       a webhook. This is the route to WhatsApp.
 *   RESEND_API_KEY      Send an email through Resend. Requires NOTIFY_EMAIL_TO
 *   NOTIFY_EMAIL_TO     and NOTIFY_EMAIL_FROM (a domain verified with Resend).
 *   NOTIFY_EMAIL_FROM
 *   NOTIFY_SECRET       Optional shared secret. When set, requests must carry a
 *                       matching x-notify-secret header. Set this — the function
 *                       URL is otherwise callable by anyone who learns it.
 *
 * Both channels can run at once, and that is the recommended setup: email is
 * the one that still arrives when a relay's free tier runs out.
 *
 * The directory is still called notify-enquiry although it now handles orders
 * too. The name is the deployed function's URL, and that URL is stored in
 * app_config on the live database — renaming it would mean redeploying and
 * updating that row in the right order, for a cosmetic gain. Rename it only if
 * you are certain it was never configured.
 *
 * Deliberately always returns 200, even when a provider fails. The submission
 * is already safely in the database by the time this runs; answering with an
 * error would only make the caller retry and duplicate notifications. Failures
 * are logged instead, and visible in the function logs.
 */

// deno-lint-ignore-file no-explicit-any
declare const Deno: { env: { get(key: string): string | undefined } };

import { type Notification, readServiceAccount, send as sendToPhone } from "./fcm.ts";
import {
  GAIN_MARKS,
  gainCrossing,
  type GoldPosition,
  goldPosition,
  type Lang,
  type PortfolioEntry,
  type PostedRates,
  snapshotFrom,
  summariseGain,
  summariseWeekly,
} from "./portfolio.ts";

/** Which table the row came from. Absent when an older trigger posts the bare row. */
export type Source =
  | "enquiries"
  | "orders"
  | "custom_orders"
  /** The first publish of a day's board. */
  | "gold_rates"
  /** A later save, the same day, that moved a gold figure. */
  | "gold_rates_update"
  /** The first pieces added to the catalogue on a given day. */
  | "new_pieces";

/** The sources that go out to customers' phones rather than in to the shop. */
const TO_PHONES: readonly string[] = ["gold_rates", "gold_rates_update", "new_pieces"];

type EnquiryRecord = {
  id?: string;
  type?: string;
  name?: string;
  phone?: string;
  city?: string | null;
  email?: string | null;
  subject?: string | null;
  message?: string | null;
  wedding_date?: string | null;
  budget_range?: string | null;
  preferred_time?: string | null;
  product_sku?: string | null;
  created_at?: string;
};

type OrderItem = {
  sku?: string;
  name?: string;
  karat?: string;
  grossWeightG?: number;
  unitPricePkr?: number;
  quantity?: number;
};

type OrderRecord = {
  id?: string;
  reference?: string;
  name?: string;
  phone?: string;
  city?: string | null;
  notes?: string | null;
  items?: OrderItem[];
  item_count?: number;
  total_pkr?: number;
  created_at?: string;
};

type CustomOrderRecord = {
  id?: string;
  reference?: string;
  name?: string;
  phone?: string;
  city?: string | null;
  category_slug?: string | null;
  size?: string | null;
  description?: string | null;
  image_path?: string | null;
  voice_path?: string | null;
  created_at?: string;
};

type AnyRecord = EnquiryRecord & OrderRecord & CustomOrderRecord;

const TYPE_LABELS: Record<string, string> = {
  bridal: "Bridal consultation request",
  contact: "Contact enquiry",
  callback: "Callback request",
  product: "Product enquiry",
};

/** Rupees as the shop writes them, so the figure reads the same as the bill. */
function pkr(value: number | undefined): string | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return `Rs. ${Math.round(value).toLocaleString("en-PK")}`;
}

/** Drops the empty rows, so a short enquiry produces a short message. */
function rowsToLines(rows: Array<[string, string | null | undefined]>): string[] {
  return rows.filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`);
}

function summariseEnquiry(record: EnquiryRecord) {
  const label = TYPE_LABELS[record.type ?? ""] ?? "Website enquiry";

  const lines = rowsToLines([
    ["Name", record.name],
    ["Phone", record.phone],
    ["City", record.city],
    ["Email", record.email],
    ["About", record.subject],
    ["Wedding date", record.wedding_date],
    ["Budget", record.budget_range],
    ["Preferred time", record.preferred_time],
    ["Piece", record.product_sku],
  ]);

  if (record.message) lines.push("", record.message);

  return {
    subject: `${label}${record.name ? ` — ${record.name}` : ""}`,
    lines,
  };
}

function summariseOrder(record: OrderRecord) {
  const lines = rowsToLines([
    ["Reference", record.reference],
    ["Name", record.name],
    ["Phone", record.phone],
    ["City", record.city],
    ["Total", pkr(record.total_pkr)],
  ]);

  /*
   * The pieces themselves, because the first thing the shop does with an order
   * is find them in the tray. A notification that says "3 items" sends someone
   * to the dashboard to learn what they are.
   */
  const items = Array.isArray(record.items) ? record.items : [];
  if (items.length > 0) {
    lines.push("", `Pieces (${record.item_count ?? items.length}):`);
    for (const item of items) {
      // The quantity belongs to the name, not beside it as its own column.
      const named = item.name ?? item.sku ?? "Piece";
      const parts = [
        item.quantity && item.quantity > 1 ? `${item.quantity} x ${named}` : named,
        item.karat,
        typeof item.grossWeightG === "number" ? `${item.grossWeightG} g` : null,
        pkr(item.unitPricePkr),
      ].filter(Boolean);
      lines.push(`  - ${parts.join(" · ")}`);
    }
  }

  if (record.notes) lines.push("", `Notes: ${record.notes}`);

  return {
    subject: `New order${record.reference ? ` ${record.reference}` : ""}${
      record.name ? ` — ${record.name}` : ""
    }`,
    lines,
  };
}

function summariseCustomOrder(record: CustomOrderRecord) {
  const lines = rowsToLines([
    ["Reference", record.reference],
    ["Name", record.name],
    ["Phone", record.phone],
    ["City", record.city],
    ["Category", record.category_slug],
    ["Size", record.size],
  ]);

  /*
   * The bucket is private, so a link here would not open. Saying an attachment
   * exists is the useful part — it tells whoever reads this on their phone that
   * the dashboard is worth opening rather than replying blind.
   */
  const attachments = [
    record.image_path ? "photograph" : null,
    record.voice_path ? "voice note" : null,
  ].filter(Boolean);
  if (attachments.length > 0) {
    lines.push("", `Attached: ${attachments.join(" and ")} — open the admin panel to see it.`);
  }

  if (record.description) lines.push("", record.description);

  return {
    subject: `Custom order${record.reference ? ` ${record.reference}` : ""}${
      record.name ? ` — ${record.name}` : ""
    }`,
    lines,
  };
}

/**
 * Human-readable summary, used for the email body and the webhook text field.
 * Exported so the formatting can be tested without a Deno runtime.
 *
 * `source` is the table the row came from. It is optional because an older
 * trigger posts the bare row with no wrapper; in that case this falls back to
 * the enquiry shape, which is what that trigger was installed for.
 */
export function summarise(
  record: AnyRecord,
  source?: string,
): { subject: string; lines: string[] } {
  if (source === "orders") return summariseOrder(record);
  if (source === "custom_orders") return summariseCustomOrder(record);
  return summariseEnquiry(record);
}

// ---------------------------------------------------------------------------
// The day's rates, out to the phones that asked
// ---------------------------------------------------------------------------

/**
 * What the gold_rates trigger posts: the day, the figures as published, and,
 * since 20261218090000, where the gold stood just before this save (24K and
 * 22K then; pathor and per gram as well since 20261219090000). Since
 * 20261219090000 also `weekly`, true on the first board of a week, and with it
 * `week_ago`, the board a week back.
 */
type RateRecord = {
  rate_date?: string;
  rates?: PostedRates;
  previous?: PostedRates;
  weekly?: boolean;
  week_ago?: PostedRates;
};

/** What the products trigger posts: how many arrived, and the first of them. */
type PiecesRecord = {
  alert_date?: string;
  count?: number;
  name?: string | null;
  category?: string | null;
};

/**
 * The channels the app creates, and the pages a tap opens. All four are
 * agreed with src/lib/push.ts on the website side; changing one means changing
 * the other.
 */
const RATE_CHANNEL = "rates";
const RATE_PATH = "/gold-rate-in-mandi-bahauddin-today";
const PIECES_CHANNEL = "pieces";
const PIECES_PATH = "/new-arrivals";

/**
 * The two notifications about a customer's own gold. Agreed with
 * PORTFOLIO_CHANNEL and PORTFOLIO_ALERT_PATH in src/lib/push.ts. The path is a
 * page of the website, the account page, so a tap still lands somewhere that
 * makes sense in a build that does not answer it with its own screen.
 */
const PORTFOLIO_CHANNEL = "portfolio";
const PORTFOLIO_PATH = "/account";

/**
 * What the rate notification says.
 *
 * 24K and 22K, per tola, because those are the two figures people ask for at
 * the counter — 24K is what the market quotes and 22K is what jewellery is
 * sold at. Anything else the shop published is a tap away on the rate page.
 * If neither is there, whatever gold was published stands in.
 *
 * `changed` is a later save on a day already announced. The figures are set
 * out the same way, because the new figures are the whole of the news; only
 * the heading says that this is a change and not the morning.
 */
export function summariseRates(
  record: RateRecord,
  changed = false,
): { title: string; body: string } {
  // The day's rows carry silver as well; this notification is about the gold.
  // The same three karats as GOLD_KARATS in src/lib/rates.ts.
  const gold = (Array.isArray(record.rates) ? record.rates : []).filter(
    (rate) => rate.per_tola_pkr && ["24K", "23.65K", "22K"].includes(rate.karat ?? ""),
  );

  const quoted = ["24K", "22K"]
    .map((karat) => gold.find((rate) => rate.karat === karat))
    .filter((rate): rate is NonNullable<typeof rate> => Boolean(rate));

  const shown = quoted.length > 0 ? quoted : gold;

  const figures = shown.map((rate) => `${rate.karat} ${pkr(rate.per_tola_pkr)}`).join("  ·  ");

  return {
    title: changed ? "The gold rate has changed" : "Today's gold rate is in",
    body: figures
      ? `${figures} per tola`
      : changed
        ? "Tap to see the new rates."
        : "Tap to see the day's rates.",
  };
}

/**
 * What the new-pieces notification says.
 *
 * The first piece by the name the shop gave it, and how many came with it.
 * Nothing is described that the shop did not write: no adjectives, no price,
 * no "stunning" — a name, a collection and a count, all three read from the
 * rows that were just added.
 */
export function summarisePieces(record: PiecesRecord): { title: string; body: string } {
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const category = typeof record.category === "string" ? record.category.trim() : "";
  const count = typeof record.count === "number" && record.count > 1 ? Math.floor(record.count) : 1;

  const title = "New at Al-Madina Jewellers";

  if (!name) return { title, body: "New pieces have arrived. Tap to see them." };

  const others = count - 1;
  if (others > 0) {
    return {
      title,
      body: `${name} and ${others} more ${others === 1 ? "piece" : "pieces"}. Tap to see them.`,
    };
  }

  return { title, body: `${name}${category ? ` · ${category}` : ""}. Tap to see it.` };
}

// ---------------------------------------------------------------------------
// Rate targets
// ---------------------------------------------------------------------------

/** The karats a phone can set a target on. Agreed with push_devices' check. */
const TARGET_KARATS = ["24K", "22K"] as const;

/** One quoted figure that moved with this save. */
export type RateCrossing = { karat: string; before: number; now: number };

function perTola(rows: RateRecord["rates"] | RateRecord["previous"], karat: string): number | null {
  if (!Array.isArray(rows)) return null;
  const value = Number(rows.find((row) => row?.karat === karat)?.per_tola_pkr);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Which target karats this save moved, from what to what.
 *
 * Nothing at all from a trigger older than 20261218090000, which posts no
 * `previous`: with no "before" there is nothing anybody's target can be said
 * to have been crossed by, and the morning goes out as it always has.
 */
export function rateCrossings(record: RateRecord): RateCrossing[] {
  const crossings: RateCrossing[] = [];
  for (const karat of TARGET_KARATS) {
    const before = perTola(record.previous, karat);
    const now = perTola(record.rates, karat);
    if (before !== null && now !== null && before !== now) {
      crossings.push({ karat, before, now });
    }
  }
  return crossings;
}

/**
 * The phones whose target this move carried the rate across, as a PostgREST
 * filter.
 *
 * Crossed means the target lies between where the rate was and where it is
 * now, with the new figure counting: a fall from 360,000 to 355,000 reaches a
 * "below 355,000" target and one at 358,000, not one at 360,000 (the rate was
 * already there, and that phone was told then) nor one at 350,000 (not yet).
 */
export function crossingFilter({ karat, before, now }: RateCrossing): string {
  const falling = now < before;
  const bounds = falling
    ? [`rate_target_pkr=gte.${now}`, `rate_target_pkr=lt.${before}`]
    : [`rate_target_pkr=gt.${before}`, `rate_target_pkr=lte.${now}`];

  return [
    `rate_target_karat=eq.${encodeURIComponent(karat)}`,
    `rate_target_direction=eq.${falling ? "below" : "above"}`,
    ...bounds,
  ].join("&");
}

/** What a phone whose target was reached reads: its karat, the figure, its own target. */
export function summariseTarget(
  crossing: RateCrossing,
  target: number,
): { title: string; body: string } {
  const falling = crossing.now < crossing.before;
  return {
    title: `${crossing.karat} has ${falling ? "fallen" : "risen"} to your target`,
    body: `${crossing.karat} ${pkr(crossing.now)} per tola  ·  your target ${pkr(target)}`,
  };
}

/**
 * Which phones a notification is for, as the filter PostgREST is asked with.
 *
 * The columns are the ones 20261113120000_push_preferences.sql adds. The
 * morning's rate goes to both kinds of rate subscriber; a change goes only to
 * those who asked for every change.
 */
const AUDIENCE = {
  gold_rates: "rate_alerts=in.(daily,every)",
  gold_rates_update: "rate_alerts=eq.every",
  new_pieces: "new_pieces=is.true",
} as const;

type Audience = keyof typeof AUDIENCE;

/**
 * The tokens of the phones that asked for this, read with the service role —
 * the table is shut to anon.
 *
 * A page at a time, because the REST API caps what one request may return
 * (a thousand rows unless the project says otherwise). Asking for everything
 * in one go does not fail when there are more than that: it answers with the
 * first page and says nothing, which would quietly leave every customer past
 * the cap untold. Ordered by id so the pages cannot overlap or skip.
 *
 * This function is deployed and the database is migrated as two separate acts,
 * and for a while one is ahead of the other. Against a database that does not
 * have the preference columns yet, PostgREST refuses the filter with a 400.
 * For the morning's rate that is answered by asking without the filter: before
 * the columns existed every row in the table was a phone that had asked for
 * exactly that, so "everybody" is the right audience and the morning's
 * notification is not lost to the order two things were deployed in. For the
 * two newer kinds it is answered with nobody — a phone cannot have asked for
 * something the database has nowhere to record.
 */
async function listDeviceTokens(url: string, key: string, audience: Audience): Promise<string[]> {
  const rows = await readDevices<{ token?: string }>(url, key, "token", AUDIENCE[audience]);

  if (rows === "no columns") {
    console.warn(
      "notify-enquiry: push_devices has no preference columns yet; apply 20261113120000_push_preferences.sql.",
    );
    if (audience !== "gold_rates") return [];
    const everybody = await readDevices<{ token?: string }>(url, key, "token", "");
    return everybody === "no columns" ? [] : everybody.flatMap((row) => row.token ?? []);
  }

  return rows.flatMap((row) => row.token ?? []);
}

/** A phone whose target this save carried the rate across. */
type TargetHit = { token: string; crossing: RateCrossing; target: number };

/**
 * The phones whose target this save reached, each with its own target figure
 * so the notification can quote it back.
 *
 * Against a database without the target columns (20261218090000 not applied
 * yet) PostgREST refuses the filter, and the answer is nobody: no phone can
 * have set a target the database has nowhere to keep.
 */
async function listTargetHits(url: string, key: string, record: RateRecord): Promise<TargetHit[]> {
  const hits: TargetHit[] = [];
  const seen = new Set<string>();

  for (const crossing of rateCrossings(record)) {
    const rows = await readDevices<{ token?: string; rate_target_pkr?: number }>(
      url,
      key,
      "token,rate_target_pkr",
      crossingFilter(crossing),
    );
    if (rows === "no columns") return [];

    for (const row of rows) {
      const target = Number(row.rate_target_pkr);
      // One target per phone, so one karat; the set is only belt and braces.
      if (!row.token || seen.has(row.token) || !Number.isFinite(target)) continue;
      seen.add(row.token);
      hits.push({ token: row.token, crossing, target });
    }
  }

  return hits;
}

/**
 * Rows of push_devices, read with the service role — the table is shut to
 * anon.
 *
 * A page at a time, because the REST API caps what one request may return
 * (a thousand rows unless the project says otherwise). Asking for everything
 * in one go does not fail when there are more than that: it answers with the
 * first page and says nothing, which would quietly leave every customer past
 * the cap untold. Ordered by id so the pages cannot overlap or skip.
 *
 * This function is deployed and the database is migrated as separate acts,
 * and for a while one is ahead of the other. Against a database that does not
 * have a column the filter names, PostgREST refuses with a 400, answered here
 * as "no columns" for the caller to decide what that means.
 */
async function readDevices<Row>(
  url: string,
  key: string,
  select: string,
  filter: string,
): Promise<Row[] | "no columns"> {
  return readPages<Row>(url, key, "push_devices", select, filter, "id");
}

/**
 * Rows of any table, a page at a time, for the reasons readDevices gives.
 *
 * A table the database does not have yet -- portfolio_push_links before
 * 20261219090000 -- comes back as a 404, and is "no columns" too: the caller
 * decides, and for a missing table the answer is always nobody.
 */
async function readPages<Row>(
  url: string,
  key: string,
  table: string,
  select: string,
  filter: string,
  order: string,
): Promise<Row[] | "no columns"> {
  const PAGE = 1000;
  // A hundred pages is a hundred thousand phones. Past that something is
  // wrong, and a loop that cannot end is worse than a short list.
  const LIMIT = 100;

  const rows: Row[] = [];
  const where = filter ? `&${filter}` : "";

  for (let page = 0; page < LIMIT; page += 1) {
    const response = await fetch(
      `${url}/rest/v1/${table}?select=${select}&order=${order}&limit=${PAGE}&offset=${page * PAGE}${where}`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );

    if (page === 0 && ((response.status === 400 && where) || response.status === 404)) {
      return "no columns";
    }

    if (!response.ok) {
      throw new Error(`could not read ${table}: ${response.status} ${await response.text()}`);
    }

    const batch = (await response.json()) as Row[];
    rows.push(...batch);

    // A short page is the last page — including a page shortened by the cap,
    // since the next one then comes back empty.
    if (batch.length < PAGE) return rows;
  }

  console.error(`notify-enquiry: stopped reading ${table} after 100 pages.`);
  return rows;
}

/**
 * Forgets the phones Google says are gone, so tomorrow's send is smaller.
 *
 * In chunks, because the tokens go in the query string: an FCM token is about
 * a hundred and sixty characters, and once quoted and escaped it is nearer a
 * hundred and seventy, so a few hundred of them in one request is a URL no
 * gateway will accept — and the prune would fail every morning on exactly the
 * backlog it exists to clear. Twenty keeps each request under four kilobytes,
 * comfortably inside the eight that servers commonly allow.
 */
async function forgetDeviceTokens(url: string, key: string, tokens: string[]) {
  const CHUNK = 20;

  for (let i = 0; i < tokens.length; i += CHUNK) {
    const list = tokens
      .slice(i, i + CHUNK)
      .map((token) => `"${token}"`)
      .join(",");

    const response = await fetch(
      `${url}/rest/v1/push_devices?token=in.(${encodeURIComponent(list)})`,
      { method: "DELETE", headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );

    if (!response.ok) {
      console.error(`notify-enquiry: could not forget dead tokens: ${response.status}`);
    }
  }
}

// ---------------------------------------------------------------------------
// A customer's own gold, out to the phones tied to it
// ---------------------------------------------------------------------------

/** A phone tied to a gold record, as portfolio_push_links holds it. */
type LinkRow = {
  portfolio_id?: string;
  weekly?: boolean;
  gain_mark_pct?: number | null;
  lang?: string;
  push_devices?: { token?: string } | null;
};

/** The columns the valuation reads, and nothing it does not. */
const BOOK_COLUMNS =
  "portfolio_id,id,kind,happened_on,weight_g,purity,karat,amount_paid_pkr,other_charges_pkr,total_cost_pkr,is_adjustment,created_at";

/**
 * The books of these portfolios, entry by entry, grouped by portfolio.
 *
 * In chunks, because the ids go in the query string, for forgetDeviceTokens'
 * reason. Fifty ids is about two kilobytes.
 */
async function readBooks(
  url: string,
  key: string,
  ids: string[],
): Promise<Map<string, PortfolioEntry[]>> {
  const CHUNK = 50;
  const books = new Map<string, PortfolioEntry[]>();

  for (let i = 0; i < ids.length; i += CHUNK) {
    const list = ids.slice(i, i + CHUNK).join(",");
    const rows = await readPages<PortfolioEntry & { portfolio_id: string }>(
      url,
      key,
      "gold_portfolio_transactions",
      BOOK_COLUMNS,
      `portfolio_id=in.(${list})`,
      "id",
    );
    if (rows === "no columns") return books;

    for (const row of rows) {
      const book = books.get(row.portfolio_id) ?? [];
      book.push(row);
      books.set(row.portfolio_id, book);
    }
  }

  return books;
}

/**
 * What one tied phone is owed for this save, if anything.
 *
 * A mark crossed comes first: it is the news, and on the week's first board
 * its body is the weekly line anyway, so the phone gets one notification and
 * not two. Otherwise the weekly summary, when it is due and was asked for.
 */
export function personalNotification(
  link: { weekly: boolean; mark: number | null; lang: Lang },
  position: GoldPosition,
  weeklyDue: boolean,
): (Pick<Notification, "title" | "body"> & { tag: string }) | null {
  const week = weeklyDue && link.weekly;
  const shown: GoldPosition = week ? position : { ...position, week: null };

  if (link.mark !== null) {
    const direction = gainCrossing(position.before, position.now, link.mark);
    if (direction) {
      return { ...summariseGain(link.mark, direction, shown, link.lang), tag: "portfolio-gain" };
    }
  }

  if (week) return { ...summariseWeekly(shown, link.lang), tag: "portfolio-weekly" };
  return null;
}

/**
 * The weekly summaries and gain alerts this save sets off.
 *
 * Nothing at all unless a phone is tied to a gold record: the links table is
 * read first, and an empty table (or none, before 20261219090000) ends it.
 * Only then are the books of the linked portfolios read -- never anybody
 * else's -- and each valued at this board, at the board just before this
 * save, and, on the week's first board, at the board a week back.
 */
async function pushPortfolios(
  account: NonNullable<ReturnType<typeof readServiceAccount>>,
  url: string,
  key: string,
  record: RateRecord,
  audience: Audience,
): Promise<{ results: Record<string, string>; dead: string[] }> {
  const none = { results: {}, dead: [] };

  const now = snapshotFrom(record.rate_date, record.rates);
  if (!now) return none;

  const weeklyDue = audience === "gold_rates" && record.weekly === true;
  const before =
    Array.isArray(record.previous) && record.previous.length > 0
      ? snapshotFrom(record.rate_date, record.rates, record.previous)
      : null;
  if (!weeklyDue && !before) return none;

  const filter = weeklyDue
    ? "or=(weekly.is.true,gain_mark_pct.not.is.null)"
    : "gain_mark_pct=not.is.null";
  const rows = await readPages<LinkRow>(
    url,
    key,
    "portfolio_push_links",
    "portfolio_id,weekly,gain_mark_pct,lang,push_devices(token)",
    filter,
    "device_id",
  );
  if (rows === "no columns" || rows.length === 0) return none;

  const weekAgo = weeklyDue ? snapshotFrom(record.rate_date, record.week_ago) : null;
  const books = await readBooks(url, key, [
    ...new Set(rows.flatMap((row) => row.portfolio_id ?? [])),
  ]);

  const positions = new Map<string, GoldPosition | null>();
  const items: Array<{ token: string; notification: Notification }> = [];

  for (const row of rows) {
    const token = row.push_devices?.token;
    if (!token || !row.portfolio_id) continue;

    let position = positions.get(row.portfolio_id);
    if (position === undefined) {
      const book = books.get(row.portfolio_id) ?? [];
      position = book.length > 0 ? goldPosition(book, { now, before, weekAgo }) : null;
      positions.set(row.portfolio_id, position);
    }
    if (!position) continue;

    const mark = (GAIN_MARKS as readonly number[]).includes(Number(row.gain_mark_pct))
      ? Number(row.gain_mark_pct)
      : null;
    const said = personalNotification(
      { weekly: row.weekly === true, mark, lang: row.lang === "ur" ? "ur" : "en" },
      position,
      weeklyDue,
    );
    if (!said) continue;

    items.push({
      token,
      notification: {
        ...said,
        path: PORTFOLIO_PATH,
        channelId: PORTFOLIO_CHANNEL,
        // A figure about somebody's own gold: hidden on a lock screen set to
        // hide private content. The text is percentages only either way.
        private: true,
      },
    });
  }

  if (items.length === 0) return none;

  const outcome = await sendAll(account, audience, items);
  return {
    results: {
      portfolio: `sent ${outcome.sent} of ${items.length}`,
      ...(outcome.failed > 0 ? { portfolioFailed: String(outcome.failed) } : {}),
    },
    dead: outcome.dead,
  };
}

/** The notification for one of the three things a phone can be told. */
function notificationFor(audience: Audience, record: AnyRecord) {
  if (audience === "new_pieces") {
    return {
      ...summarisePieces(record as PiecesRecord),
      path: PIECES_PATH,
      channelId: PIECES_CHANNEL,
      tag: "new-pieces",
    };
  }

  return {
    ...summariseRates(record as RateRecord, audience === "gold_rates_update"),
    path: RATE_PATH,
    channelId: RATE_CHANNEL,
    // The same tag for the morning and for a change: the new figures take the
    // old ones' place in the tray. It is the tag this function has always sent.
    tag: "gold-rate",
  };
}

/**
 * Sends a notification to every phone that asked for that kind.
 *
 * Deliberately quiet about failure, like the rest of this function: the rates
 * are already on the board and the pieces already in the catalogue, and the
 * trigger that called this is not waiting for an answer it could do anything
 * with.
 */
async function pushToPhones(
  audience: Audience,
  record: AnyRecord,
): Promise<Record<string, string>> {
  const account = readServiceAccount();
  if (!account) {
    console.warn("notify-enquiry: FCM_SERVICE_ACCOUNT_JSON is not set; no notification sent.");
    return { push: "not configured" };
  }

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    console.error("notify-enquiry: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.");
    return { push: "no database credentials" };
  }

  /*
   * The phones whose target this save reached hear about that, and only that:
   * the target notification quotes the new figure anyway, and two at once for
   * one save is one too many. Everybody else who asked for this kind gets the
   * usual one.
   */
  let hits: TargetHit[] = [];
  if (audience !== "new_pieces") {
    try {
      hits = await listTargetHits(url, key, record as RateRecord);
    } catch (error) {
      // The targets are the extra. The rate still goes to everybody who asked.
      console.error("notify-enquiry: could not read the rate targets:", error);
    }
  }
  /*
   * The phones tied to somebody's gold, which hear about that gold. Separate
   * from the rate: a customer can want one and not the other, and a figure
   * about their own gold is not the board's figure.
   */
  let personal: Awaited<ReturnType<typeof pushPortfolios>> = { results: {}, dead: [] };
  if (audience !== "new_pieces") {
    try {
      personal = await pushPortfolios(account, url, key, record as RateRecord, audience);
    } catch (error) {
      console.error("notify-enquiry: could not send the portfolio notifications:", error);
      personal = { results: { portfolio: `failed: ${(error as Error).message}` }, dead: [] };
    }
  }

  const told = new Set(hits.map((hit) => hit.token));
  const tokens = (await listDeviceTokens(url, key, audience)).filter((token) => !told.has(token));

  if (tokens.length === 0 && hits.length === 0) {
    await forgetDeviceTokens(url, key, personal.dead);
    return { push: "nobody is subscribed", ...personal.results };
  }

  const usual = notificationFor(audience, record);
  const targeted = await sendAll(
    account,
    audience,
    hits.map((hit) => ({
      token: hit.token,
      notification: {
        ...summariseTarget(hit.crossing, hit.target),
        path: RATE_PATH,
        channelId: RATE_CHANNEL,
        // Its own tag, so a later change to the rate that day does not take
        // the target's place in the tray before it has been read.
        tag: "rate-target",
      },
    })),
  );
  const rest = await sendAll(
    account,
    audience,
    tokens.map((token) => ({ token, notification: usual })),
  );

  const dead = [...new Set([...targeted.dead, ...rest.dead, ...personal.dead])];
  await forgetDeviceTokens(url, key, dead);

  const failed = targeted.failed + rest.failed;
  return {
    push: `sent ${rest.sent} of ${tokens.length}`,
    ...(hits.length > 0 ? { targets: `sent ${targeted.sent} of ${hits.length}` } : {}),
    ...(failed > 0 ? { failed: String(failed) } : {}),
    ...(dead.length > 0 ? { forgotten: String(dead.length) } : {}),
    ...personal.results,
  };
}

/** Sends each phone its notification, a handful at a time, and counts what happened. */
async function sendAll(
  account: NonNullable<ReturnType<typeof readServiceAccount>>,
  audience: Audience,
  items: Array<{ token: string; notification: Notification }>,
): Promise<{ sent: number; failed: number; dead: string[] }> {
  let sent = 0;
  let failed = 0;
  const dead: string[] = [];

  // In handfuls: a few hundred phones should not be a few hundred round trips
  // one after another, nor one burst that FCM reads as a flood.
  const BATCH = 8;
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    const outcomes = await Promise.all(
      batch.map(async ({ token, notification }) => {
        try {
          return await sendToPhone(account, token, notification);
        } catch (error) {
          console.error(`notify-enquiry: ${audience} notification failed:`, error);
          return "failed" as const;
        }
      }),
    );

    outcomes.forEach((outcome, index) => {
      if (outcome === "sent") sent += 1;
      else if (outcome === "dead") dead.push(batch[index]!.token);
      else failed += 1;
    });
  }

  return { sent, failed, dead };
}

async function sendWebhook(
  url: string,
  record: AnyRecord,
  source: string | undefined,
  text: string,
) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // `enquiry` is kept alongside `record` so a relay built against the older
    // payload keeps working after this deploys.
    body: JSON.stringify({ text, source: source ?? "enquiries", record, enquiry: record }),
  });
  if (!response.ok) {
    throw new Error(`webhook responded ${response.status}: ${await response.text()}`);
  }
}

async function sendEmail(record: AnyRecord, subject: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY")!;
  const to = Deno.env.get("NOTIFY_EMAIL_TO");
  const from = Deno.env.get("NOTIFY_EMAIL_FROM");

  if (!to || !from) {
    throw new Error("RESEND_API_KEY is set but NOTIFY_EMAIL_TO or NOTIFY_EMAIL_FROM is missing");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: to.split(",").map((address) => address.trim()),
      subject,
      text,
      // Only an enquiry carries an email address; an order is answered by phone.
      reply_to: record.email || undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(`resend responded ${response.status}: ${await response.text()}`);
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    const expectedSecret = Deno.env.get("NOTIFY_SECRET");
    if (expectedSecret && request.headers.get("x-notify-secret") !== expectedSecret) {
      // The only case worth refusing outright: an unauthenticated caller.
      return new Response("Forbidden", { status: 403 });
    }

    let record: AnyRecord;
    let source: string | undefined;
    try {
      const payload = await request.json();
      /*
       * Three shapes reach here: this repo's triggers post
       * { source, record }; a Supabase database webhook posts
       * { type, table, record }; and a direct call may pass the row itself.
       */
      record = payload?.record ?? payload;
      source = payload?.source ?? payload?.table;
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "invalid JSON" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    /*
     * The rates and the new pieces go the other way: out to the customers, and
     * never to the shop's own webhook or inbox. The shop just published them;
     * it does not need an email saying so.
     */
    if (source !== undefined && TO_PHONES.includes(source)) {
      let results: Record<string, string>;
      try {
        results = await pushToPhones(source as Audience, record);
      } catch (error) {
        console.error(`notify-enquiry: ${source} notification failed:`, error);
        results = { push: `failed: ${(error as Error).message}` };
      }

      return new Response(JSON.stringify({ ok: true, results }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { subject, lines } = summarise(record, source);
    const text = [subject, "", ...lines].join("\n");

    const webhookUrl = Deno.env.get("NOTIFY_WEBHOOK_URL");
    const resendKey = Deno.env.get("RESEND_API_KEY");

    const results: Record<string, string> = {};

    if (!webhookUrl && !resendKey) {
      console.warn(
        "notify-enquiry: no channel configured. Set NOTIFY_WEBHOOK_URL or RESEND_API_KEY.",
      );
      results.channels = "none configured";
    }

    if (webhookUrl) {
      try {
        await sendWebhook(webhookUrl, record, source, text);
        results.webhook = "sent";
      } catch (error) {
        console.error("notify-enquiry webhook failed:", error);
        results.webhook = `failed: ${(error as Error).message}`;
      }
    }

    if (resendKey) {
      try {
        await sendEmail(record, subject, text);
        results.email = "sent";
      } catch (error) {
        console.error("notify-enquiry email failed:", error);
        results.email = `failed: ${(error as Error).message}`;
      }
    }

    return new Response(JSON.stringify({ ok: true, results }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  },
};
