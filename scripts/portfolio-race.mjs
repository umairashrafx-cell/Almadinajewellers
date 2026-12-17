/**
 * My Gold Portfolio: the race the holdings trigger exists to win (technical
 * plan §6.3), run against the real database.
 *
 * A script and not a unit test, because the thing under test is a row lock in
 * PostgreSQL: it needs two sessions as one person, writing at the same moment.
 * Each round sets the account to exactly 10 g of 22K and then, from two
 * sessions at once:
 *
 *   - sells 10 g and 10 g   -> exactly one is saved, the other is refused
 *                              with portfolio.oversell
 *   - sells 6 g and 6 g     -> the same
 *   - buys 1 g and 1 g      -> both are saved (the lock queues, never refuses)
 *
 * and then reads the holding back: it must be what the saved rows add up to,
 * and never below zero. Fifty rounds by default -- a race that fails one time
 * in twenty is a race.
 *
 * It WRITES to the database it is pointed at. Run it only with a throwaway
 * portfolio account made for the purpose, never a customer's, and only with
 * the owner's go-ahead: every round adds rows to that account, and portfolio
 * rows are never edited or deleted one by one. --delete-account ends the run
 * by deleting the account the way the app's own Delete button does
 * (portfolio-delete), which takes its rows with it.
 *
 *   RACE_EMAIL=... RACE_PASSWORD=... bun scripts/portfolio-race.mjs [--delete-account]
 *
 * RACE_EMAIL and RACE_PASSWORD are the throwaway account's sign-in, as the
 * app's sign-in derives them from a number and PIN. The database address and
 * public key come from .env, as the app's do. RACE_RUNS changes the count.
 * Exits non-zero on the first round that breaks a rule.
 *
 * PACED, because of the site's own throttle (public.check_request): one
 * address may make 200 writes in ten minutes, and a round makes about eight.
 * Run straight through, the test is stopped by the throttle at round 25 or
 * so -- sooner if the address wrote anything else lately -- which looks like
 * a failure and is the throttle working. So it runs RACE_BATCH rounds
 * (default 15, ~120 writes, leaving room for anybody else on the same
 * connection) and then waits out the window before the next batch.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
const email = process.env.RACE_EMAIL;
const password = process.env.RACE_PASSWORD;
const runs = Number(process.env.RACE_RUNS ?? 50);
const deleteAccount = process.argv.includes("--delete-account");
const batch = Number(process.env.RACE_BATCH ?? 15);
/** The throttle's window is ten minutes; a little over, to be clear of it. */
const PAUSE_MS = 11 * 60_000;

if (
  !url ||
  !key ||
  !email ||
  !password ||
  !Number.isInteger(runs) ||
  runs < 1 ||
  !Number.isInteger(batch) ||
  batch < 1
) {
  console.error("Usage: RACE_EMAIL=... RACE_PASSWORD=... bun scripts/portfolio-race.mjs");
  console.error("(the database address and key are read from .env)");
  process.exit(2);
}

const PURITY = "22K";
const START_G = 10;
/** The shop's day, the same as the form's default. */
const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);

async function session() {
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in refused: ${error.message}`);
  return client;
}

function entry(portfolioId, kind, grams) {
  return {
    id: crypto.randomUUID(),
    portfolio_id: portfolioId,
    kind,
    happened_on: today,
    weight_g: grams,
    purity: PURITY,
    rate_per_tola_pkr: 350000,
    amount_paid_pkr: 0,
    making_charges_pkr: 0,
    other_charges_pkr: 0,
    counterparty: null,
    notes: "race test",
  };
}

async function insert(client, row) {
  const { error } = await client.from("gold_portfolio_transactions").insert(row);
  if (!error) return "saved";
  if (error.message?.includes("portfolio.oversell")) return "oversell";
  throw new Error(`Insert failed for another reason: ${error.code} ${error.message}`);
}

async function held(client) {
  const { data, error } = await client
    .from("gold_portfolio_transactions")
    .select("signed_weight_g")
    .eq("purity", PURITY);
  if (error) throw new Error(`Read failed: ${error.message}`);
  return Math.round(data.reduce((sum, r) => sum + Number(r.signed_weight_g), 0) * 1000) / 1000;
}

/** Brings the holding to exactly START_G, one session, no race. */
async function reset(client, portfolioId) {
  const now = await held(client);
  if (now === START_G) return;
  const kind = now < START_G ? "purchase" : "sale";
  const grams = Math.round(Math.abs(START_G - now) * 1000) / 1000;
  if ((await insert(client, entry(portfolioId, kind, grams))) !== "saved") {
    throw new Error(`Could not set the holding to ${START_G} g (was ${now} g)`);
  }
}

async function race(a, b, portfolioId, kind, grams) {
  const outcomes = await Promise.all([
    insert(a, entry(portfolioId, kind, grams)),
    insert(b, entry(portfolioId, kind, grams)),
  ]);
  return outcomes.filter((o) => o === "saved").length;
}

function check(round, what, ok, detail) {
  if (ok) return;
  console.error(`Round ${round}: ${what} -- ${detail}`);
  process.exit(1);
}

const a = await session();
const b = await session();
const { data: portfolioId, error: ensureError } = await a.rpc("portfolio_ensure");
if (ensureError || typeof portfolioId !== "string") {
  throw new Error(`Could not open the portfolio: ${ensureError?.message ?? "no id"}`);
}

for (let round = 1; round <= runs; round++) {
  if (round > 1 && (round - 1) % batch === 0) {
    console.log(`${round - 1}/${runs} rounds held; waiting out the throttle's window`);
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  await reset(a, portfolioId);
  const tens = await race(a, b, portfolioId, "sale", 10);
  check(round, "10 g + 10 g sales", tens === 1, `${tens} saved, expected 1`);
  check(round, "holding after 10 + 10", (await held(a)) === 0, `${await held(a)} g, expected 0`);

  await reset(a, portfolioId);
  const sixes = await race(a, b, portfolioId, "sale", 6);
  check(round, "6 g + 6 g sales", sixes === 1, `${sixes} saved, expected 1`);
  check(round, "holding after 6 + 6", (await held(a)) === 4, `${await held(a)} g, expected 4`);

  const buys = await race(a, b, portfolioId, "purchase", 1);
  check(round, "1 g + 1 g purchases", buys === 2, `${buys} saved, expected 2`);
  check(round, "holding after the buys", (await held(a)) === 6, `${await held(a)} g, expected 6`);

  if (round % 10 === 0 || round === runs) console.log(`${round}/${runs} rounds held`);
}

console.log(`All ${runs} rounds: one sale of two saved every time, both purchases saved.`);

if (deleteAccount) {
  const { error } = await a.functions.invoke("portfolio-delete", { body: {} });
  if (error)
    throw new Error(`The rounds passed, but deleting the account failed: ${error.message}`);
  console.log("Test account deleted.");
}
