# My Gold Portfolio — technical plan

Stage 2 of two. Read `MY_GOLD_PORTFOLIO_AUDIT.md` first: it establishes what is
already in this repository and this database, and this document assumes all of
it. Where the two disagree, the audit is the one that was checked against real
rows.

Stages 1 and 2 have since been built: the migration and the arithmetic are in
#268, and the sign-up is in #269: a library, plus the Edge Function that opens the
account. The migration was **applied to the live database on 17 December**. The SQL below is the specification that was reviewed. **Where it differs
from the migration, follow the migration** — the next section lists every
difference.

The plan was written against the recommendations in §0 of the audit:

- ~~the portfolio belongs to a **ledger customer** (`customers.id`), not to a
  new kind of user~~ — **superseded on 17 December.** The owner opened it to
  everybody, so a portfolio belongs to a sign-in (`auth.users.id`);
- a holding is valued at **the rate the shop would quote for that purity**, via
  `sellingRateFor`, not at `24K × k/24`;
- **no `is_admin()` branch** on the portfolio's read policies;
- charts offer **only the windows `gold_rates` can support**.

Each of those affects the schema, which is why changing the first one after
review mattered. The changes are listed next.

---

## What changed after review

Everything here was decided, or found while building, after this plan was
reviewed. Each change is now in the migration in #268 or the library in #269,
and the sections below have been updated to match.

- **A portfolio belongs to a sign-in, not to a ledger customer.** The owner
  decided the feature is for everybody. `gold_portfolios.auth_user_id`
  references `auth.users`. `current_portfolio_id()` and `portfolio_ensure()`
  read `auth.uid()` and never call `current_customer_id()`. Two consequences,
  both intended: an administrator who uses the feature gets a portfolio like
  anyone else, and a customer whose **ledger** is archived keeps their portfolio.
- **There is a sign-up now, in its own address space (#269).** Addresses are
  `<number>@portfolio.<the shop's domain>` and can never land on the ledger's
  `<number>@customers.…`. Audit §2.3 explains why, and records the two costs
  that were accepted: numbers are not verified, and one person can end up with
  two accounts. §8's "No self-registration" no longer holds. The account is
  opened by the `portfolio-signup` Edge Function, behind
  `portfolio_signup_gate()`, and never by Auth's public sign-up, which would let
  the caller choose any address.
- **The oversell check is a trigger, not `portfolio_record_sale`.** It runs
  `AFTER INSERT OR UPDATE OR DELETE` on the transactions table, locks the parent
  portfolio row, and refuses with `portfolio.oversell:<purity>:<grams>`. It
  holds no matter how a write arrives, so writes are ordinary table writes
  under RLS. **None of §3.2's write RPCs were built**, because the trigger made
  them unnecessary. `portfolio_value_series` is the exception: it is still to
  come, at Stage 6.
- **One thing §4.2 asked for that the trigger does not do: check order.** It
  re-checks the total held of each purity, so an edit that cuts an early
  purchase until a later sale is more than was held **is** refused. A sale dated
  before the purchase that covers it is **not** refused, because the totals
  still balance. `src/lib/portfolio.ts` reports that case as `inconsistent`,
  so a screen can show it. The database does not stop it.
- **`portfolio_ensure()` moved to Stage 1**, so the migration works on its own
  and the policies can be tested with two accounts before any screen exists.
- **Every policy wraps its lookup in `(SELECT …)`**, so it runs once per
  statement instead of once per row, as Supabase's `auth_rls_initplan`
  advisory asks. The policies are now named "A signed-in person may …".
- **The privacy claim has a written limit.** The policies keep staff out of the
  panel and the API, but not out of a PIN reset. See audit §6.3.
- **Stage 3 found that a portfolio with entries could not be deleted.**
  Deleting the portfolio cascades to its entries, each deleted entry fired the
  audit trigger, and the trigger filed a history row against the portfolio
  that was being deleted, so the foreign key refused the whole delete. The
  same failure blocked deleting the sign-in, and so the shop's own
  `customer-accounts` delete for a customer who had entries. Migration
  `20261217150000` makes the trigger skip the history row when its portfolio
  is already gone; the cascade deletes the history anyway.
- **Deleting an account is the `portfolio-delete` Edge Function (Stage 3)**,
  which Play requires of an app with a sign-up. It acts only on the caller's
  own session. Somebody who signed up for the portfolio alone loses the
  sign-in, and the cascade takes the rest. A ledger customer or an
  administrator loses the portfolio only, because their sign-in belongs to the
  shop's book. The privacy policy has a `#delete-account` section for Play's
  web link.
- **The dashboard reads and never creates.** It does not call
  `portfolio_ensure()`: a screen that only looks must not bring back a
  portfolio its owner has just deleted. The first entry creates it (Stage 4).

---

## 1. Database architecture

### 1.1 Three tables, and one that is deliberately absent

```
auth.users  (exists — a sign-in, ledger customer or not)
    │ 1:1
    ▼
gold_portfolios ──────────────┐
    │ 1:N                     │ the row to lock, and where
    ▼                         │ per-portfolio settings live
gold_portfolio_transactions   │
    │                         │
    │ trigger-written only    │
    ▼                         │
gold_portfolio_audit ─────────┘
```

**`portfolio_snapshots` is not in this plan.** A snapshot is _holdings as of
date D × the published rate for D_, and both inputs are already in the database:
the transactions give the holdings, `gold_rates` gives the rate. A snapshot
table would be a cache that can drift from its own inputs — the exact failure
`customer_transactions` has no balance column in order to avoid. §2.6 specifies
the series as a function instead. If a real phone on a real connection turns out
to be slow, a materialised cache can be added later with no change to anything
that reads it; the inverse — removing a stored history people have come to
trust — is not reversible.

### 1.2 `gold_portfolios`

```sql
CREATE TABLE public.gold_portfolios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  /* One portfolio per sign-in. UNIQUE and not the primary key, so a second
   * portfolio for one person is a schema change rather than an accident.
   * CASCADE, where customers.auth_user_id is SET NULL: the sign-in is the
   * only thing that identifies a portfolio, so a row whose auth user is gone
   * can never be reached again. The cost is stated in the migration --
   * deleting an auth user destroys that person's whole history. */
  auth_user_id uuid NOT NULL UNIQUE
    REFERENCES auth.users (id) ON DELETE CASCADE,

  /* Per-portfolio settings. Grams or tola is how the customer thinks, and
   * every form should open in the unit they last used. */
  preferred_unit text NOT NULL DEFAULT 'tola'
    CHECK (preferred_unit IN ('g', 'tola')),

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

No balances, no totals, no counts. Everything a screen shows is a sum over
`gold_portfolio_transactions`, for the reason the ledger migration gives: _"a
stored total is a second source of truth about money, and the day it disagrees
with the entries that made it nobody can tell which one is wrong."_

The row exists so that a write can take `SELECT … FOR UPDATE` on it and
serialise every change to one person's holdings (§4.2). That is the whole
reason this is a table.

### 1.3 `gold_portfolio_transactions`

```sql
CREATE TABLE public.gold_portfolio_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  portfolio_id uuid NOT NULL
    REFERENCES public.gold_portfolios (id) ON DELETE CASCADE,

  /*
   * Three shapes, and only three.
   *
   *   purchase    gold the customer acquired, from anywhere
   *   sale        gold the customer disposed of, to anywhere
   *   adjustment  a correction: a weighing that came out different, gold
   *               given away, gold inherited. Signed by `weight_g` being
   *               positive on a kind that adds, so an adjustment is filed as
   *               a purchase or a sale with `is_adjustment` set rather than
   *               as a fourth direction — see the note below.
   *
   * There is no signed "adjustment" kind for the same reason the ledger has
   * none: an entry whose direction depends on the sign of its amount is an
   * entry somebody files backwards one busy afternoon.
   */
  kind text NOT NULL,

  /* The day the customer says it happened, in Pakistan. A date and not a
   * timestamp, like the ledger: people remember days. */
  happened_on date NOT NULL
    DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date,

  /* Grams, to a milligram, as the scale reads. Tola is a presentation of
   * this, worked out once in TypeScript. Storing tola would mean storing a
   * rounded figure and recomputing grams from it, which loses the weighing. */
  weight_g numeric(10, 3) NOT NULL,

  /* "24K", "23.65K", "22K" … Free text with a CHECK on shape, not an enum:
   * a hallmark can read 19.5K, and the audit records that the board's own
   * list has changed twice already. */
  purity text NOT NULL,

  /* The rate the customer transacted at, per tola, as they remember or as
   * the bill says. Typed by hand for a historical purchase, because
   * gold_rates only reaches back to 2026-08-17 (see the audit, §3.3). */
  rate_per_tola_pkr numeric(12, 2) NOT NULL,

  /*
   * What actually changed hands. THE CUSTOMER'S OWN FIGURE.
   *
   * Never forced to equal weight × rate, and deliberately not generated. A
   * bill is negotiated: a regular customer gets a rupee or two off the tola,
   * old gold is argued over, and a round figure is paid. The computed gold
   * value is shown beside this on the form so the difference is visible, and
   * the difference is information, not an error.
   */
  amount_paid_pkr numeric(12, 2) NOT NULL,

  /* Cost, and never recoverable gold value. Both optional. */
  making_charges_pkr numeric(12, 2) NOT NULL DEFAULT 0,
  other_charges_pkr numeric(12, 2) NOT NULL DEFAULT 0,

  /* Who it was with. Free text; the shop's own name is just one value. */
  counterparty text,
  notes text,

  /* A correction rather than a real transaction. Kept out of "total bought"
   * and "total sold", counted in holdings and in cost basis. */
  is_adjustment boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

**Generated columns**, so no client can disagree about the derived weights:

```sql
ALTER TABLE public.gold_portfolio_transactions
  /* The karat as a number, parsed once, in the database. Everything below
   * depends on it, and a purity the regex cannot read is refused by the
   * CHECK rather than silently valued at zero. */
  ADD COLUMN karat numeric(4, 2) GENERATED ALWAYS AS (
    (regexp_match(purity, '^([0-9]+(\.[0-9]+)?)K$'))[1]::numeric
  ) STORED,

  /* Signed grams. The one definition of what a kind does to a holding. */
  ADD COLUMN signed_weight_g numeric(11, 3) GENERATED ALWAYS AS (
    CASE WHEN kind = 'purchase' THEN weight_g ELSE -weight_g END
  ) STORED,

  /* Total acquisition cost: the gold, plus the making, plus the rest.
   * On a sale this is the gross proceeds less nothing -- charges on a sale
   * are the buyer's, and if the customer paid a commission it goes in
   * other_charges and reduces what they netted. */
  ADD COLUMN total_cost_pkr numeric(14, 2) GENERATED ALWAYS AS (
    amount_paid_pkr + making_charges_pkr + other_charges_pkr
  ) STORED;
```

`karat` as a stored generated column is worth the space: §2 pools cost basis
_per purity_, and every holdings query groups on it. Parsing a text purity in
TypeScript on every read, in two codebases, is how `normaliseGoldPurity` and
`karatOf` came to exist twice already.

**Constraints:**

```sql
ALTER TABLE public.gold_portfolio_transactions
  ADD CONSTRAINT gold_portfolio_transactions_limits CHECK (
    kind IN ('purchase', 'sale')

    /* A weighing, not a blank line. Ten kilograms is the same slipped-decimal
     * guard the ledger uses: about 857 tola, far past anything a private
     * holder has. */
    AND weight_g > 0 AND weight_g <= 10000

    /* A gold purity and nothing else. 999 (silver) and a 25K that cannot
     * exist are both refused here rather than priced. Same rule as
     * normaliseGoldPurity in src/lib/rates.ts, said again on this side of
     * the wire because the publishable key means anybody can post directly. */
    AND purity ~ '^[0-9]+(\.[0-9]+)?K$'
    AND (regexp_match(purity, '^([0-9]+(\.[0-9]+)?)K$'))[1]::numeric
        BETWEEN 1 AND 24

    /* A rate somebody paid. The cap is ten lakh a tola -- about 2.5x today's
     * board, so it will need raising one day, which is the right kind of
     * problem. */
    AND rate_per_tola_pkr > 0 AND rate_per_tola_pkr <= 1000000

    AND amount_paid_pkr >= 0 AND amount_paid_pkr <= 100000000
    AND making_charges_pkr >= 0 AND making_charges_pkr <= 100000000
    AND other_charges_pkr >= 0 AND other_charges_pkr <= 100000000

    /*
     * Nineteen ninety. The ledger floors at 2020 because that is when the
     * shop's book begins; this floors far earlier because a historical
     * purchase is the whole point of the feature, and a customer who bought
     * at their own wedding in 1994 should be able to say so.
     *
     * No future dates: the CHECK cannot express "not after today" (it is not
     * immutable), so the guard trigger does it -- see 4.1.
     */
    AND happened_on >= DATE '1990-01-01'

    AND (counterparty IS NULL OR length(btrim(counterparty)) <= 80)
    AND (notes IS NULL OR length(btrim(notes)) <= 300)
  );
```

**Indexes**, the ledger's own shapes because they are the same queries:

```sql
CREATE INDEX gold_portfolio_transactions_book_idx
  ON public.gold_portfolio_transactions
     (portfolio_id, happened_on DESC, created_at DESC);

/* Holdings and basis are grouped per purity, per portfolio. */
CREATE INDEX gold_portfolio_transactions_holdings_idx
  ON public.gold_portfolio_transactions (portfolio_id, purity, happened_on);
```

### 1.4 `gold_portfolio_audit`

The `gold_rate_history` shape, for the same reason: _"an audit trail that can be
skipped without anyone noticing is not one, and would be worse than none,
because it would be believed."_

```sql
CREATE TABLE public.gold_portfolio_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  /* Which portfolio, not which row: the transaction may since have been
   * deleted, so this deliberately carries no foreign key to it. The
   * portfolio FK stays, because a deleted portfolio has nobody to show it to. */
  portfolio_id uuid NOT NULL
    REFERENCES public.gold_portfolios (id) ON DELETE CASCADE,
  transaction_id uuid NOT NULL,

  action text NOT NULL CHECK (action IN ('insert', 'update', 'delete')),

  /* The whole row, before and after. Null on the side that does not exist.
   * jsonb rather than a column per field: this table must not need a
   * migration every time the transaction table gains one, and nothing queries
   * inside it -- it is read as a list of changes, newest first. */
  old_row jsonb,
  new_row jsonb,

  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX gold_portfolio_audit_book_idx
  ON public.gold_portfolio_audit (portfolio_id, changed_at DESC);
```

Written by one `SECURITY DEFINER` row trigger and nothing else. **No API role is
granted INSERT, UPDATE or DELETE on it**, so the append-only property does not
rest on the absence of a policy — exactly as `gold_rate_history` does it.

The customer may read their own audit (it is their book, and "what did I change"
is a fair question). Admins may not — see §5.4.

---

## 2. The calculation engine

All of it in `src/lib/portfolio.ts`. Pure functions: rows in, figures out, no
React and no network, which is the only reason it can be tested. The screens are
a layout of these results and nothing more — the arrangement `src/lib/reports.ts`
already uses.

### 2.1 Units

```ts
import { TOLA_IN_GRAMS } from "@/lib/rates"; // 11.6638
```

`TOLA_IN_GRAMS`, not `SHEET_TOLA_GRAMS` (11.664). The sheet constant exists
because counter staff check the admin calculator against a spreadsheet; a
customer's portfolio is not a counter document. **Decided once, here, so it does
not drift** — and noted in the audit (§3.6) that the ledger screen sitting beside
it converts with the other one, a difference of about Rs 3 on a lakh.

```ts
export function toGrams(amount: number, unit: WeightUnit): number;
export function toTola(grams: number): number;
```

`WeightUnit` is already `"g" | "tola"` in `src/lib/rates.ts`. Reuse it.

### 2.2 Money and weight arithmetic

Integer paisa and integer milligrams, via the ledger's own `toPaisa` and
`toMilligrams` from `src/lib/customers.ts`. A portfolio is repeated addition and
`0.1 + 0.2` is not `0.3` in a double. Both return `null` on unreadable input, and
every total here propagates `NaN` rather than skipping a row — _"a total quietly
missing a purchase is the worst answer available here: it is wrong and it looks
right."_

### 2.3 Equivalent 24K weight

```ts
/** Pure gold content. A display figure, never a valuation step — see §2.4. */
export function pureGrams(grams: number, karat: number): number {
  return (grams * karat) / 24;
}
```

This is the spec's formula and it is correct _as a statement about metal_. It is
shown on screen ("4.583 tola, 4.316 tola of pure gold") and it is **not** what
the value is computed from.

### 2.4 Valuation — the part the audit says most of the design turns on

```ts
import { sellingRateFor, metalValue, rateFor } from "@/lib/rates";

export type HoldingValue = {
  purity: string;
  grams: number;
  /** The rate used, per tola. */
  ratePerTola: number;
  /** True when the board does not publish this purity and the rate was
   *  worked out from Pathor. The screen must say so. */
  derived: boolean;
  valuePkr: number;
};
```

Rules, each of which exists because the audit found a way to get it wrong:

1. **`sellingRateFor(snapshot, purity)`, never `24K × k/24`.** The shop's purity
   ladder hangs off Pathor (23.65K), not off 24K. The spec's rule overstates a
   22K holding by `23.65/24` → **1.46%**, which on five tola of 22K is about
   Rs 27,000. Audit §3.4 has the worked example against the 15 December board.
2. **23.65K is never treated as 24K.** `sellingRateFor` returns the published
   Pathor row for it; only a purity the board does not publish is derived.
3. **No published board, no valuation.** `if (!snapshot?.date) return undefined`,
   the same refusal `zakatFor`, `priceEntry`, `sellingRateFor` and
   `buyingRateFor` all make. `FALLBACK_SNAPSHOT` must never price a portfolio.
4. **A derived rate is labelled.** `sellingRateFor` returns a bare `MetalRate`
   with no flag; `boardRateFor` in `src/lib/entry-pricing.ts` returns
   `{ karat, perTola, derived }`. The portfolio needs the flagged form
   everywhere. **Widen `boardRateFor` (or add a sibling beside it) rather than
   writing a third purity→rate rule** — there are already two and they disagree
   about 20K (audit §3.5a).
5. **Price off the unit the customer typed in.** `metalValue(amount, unit, rate)`
   already does this, deliberately: _"Going via per-gram for a tola input would
   land a rupee or two off the published per-tola figure, and that is exactly the
   arithmetic buyers check."_
6. **The timestamp travels with the figure.** Every screen showing a value shows
   `formatRateStamp(snapshot)` and, when the board is not today's,
   `rateAgeNote(snapshot)` — both already written.

**Which rate, though** — the board (what the shop sells at) or the 20K buy-back
(what the customer would receive) — is decision 2 in the audit, and they are 18%
apart. The plan's shape does not change either way: one `basis` parameter,
`"board" | "buyback"`, threaded from a setting, with the screen saying in a short
line which it is showing. The _default_ is the owner's call. The honest default
for "what is my gold worth" is the buy-back; the friendlier one is the board.

### 2.5 Cost basis, holdings, and P/L

**Weighted average, pooled per purity.** Per purity and not per portfolio,
because the spec requires that a sale cannot exceed the holding _of that purity_,
and a single pool cannot answer that question. Each purity is its own book.

```ts
export type PurityPool = {
  purity: string;
  karat: number;
  /** Grams still held. */
  grams: number;
  /** Cost of the grams still held — purchases' total_cost, less the share
   *  allocated out by every sale so far. */
  costBasisPkr: number;
  /** costBasisPkr / grams. "Average purchase rate", per gram. */
  avgCostPerGram: number;
  /** Gross grams ever bought, and ever sold. */
  boughtG: number;
  soldG: number;
  /** Proceeds less allocated basis, summed over every sale. */
  realisedPkr: number;
};
```

The algorithm, which must run **in `happened_on` order and then `created_at`
order** so that two entries on one day are applied the way they were filed:

```
for each transaction, oldest first:
  purchase:
    grams      += weight_g
    costBasis  += total_cost_pkr          (gold + making + other)
  sale:
    if weight_g > grams  → refuse (§4.2 makes this unreachable server-side,
                                   and §6 tests it anyway)
    share       = weight_g / grams        (before the subtraction)
    allocated   = costBasis * share
    realised   += amount_paid_pkr - allocated
    grams      -= weight_g
    costBasis  -= allocated
```

Three things to get right, each of which is a test in §6:

- **`share` is taken before the subtraction**, or a full sale allocates less than
  the whole basis and leaves a residue behind on zero grams.
- **Making charges and other charges are in the basis, and are not recoverable.**
  A customer who paid 18% making and sells the gold back the next week is down
  that 18%, and the arithmetic says so. This is correct and it will look bad;
  audit §11.8 says why the screen must not explain it in a paragraph.
- **A fully-sold pool is zeroed, not left at 1e-15.** Clamp `grams` and
  `costBasis` to zero below the ledger's own thresholds (a tenth of a gram for
  gold; a rupee for money), using the existing `metalStandingOf` and `standingOf`
  reasoning rather than inventing new epsilons.

Then:

```ts
export type PortfolioSummary = {
  pools: PurityPool[];
  /** Totals across pools. */
  totalGrams: number;
  totalPureGrams: number; /** display only (§2.3) */
  totalCostBasisPkr: number;
  /** undefined when the board cannot be read — never 0. */
  marketValuePkr: number | undefined;
  unrealisedPkr: number | undefined;
  /** unrealised / costBasis. undefined when basis is 0 or value is unknown. */
  returnPct: number | undefined;
  realisedPkr: number;
  /** Any pool whose rate had to be derived, so the screen can say "estimate". */
  anyDerived: boolean;
  /** Purities the board cannot price at all, as zakatFor's `unpriced` does. */
  unpriced: number;
};
```

**`undefined`, not zero, when the board cannot be read.** A portfolio showing
"Rs 0 current value" because a query failed is the worst available answer.

**Realised and unrealised are kept apart and never summed.** One is money that
has happened; the other is a number that moves every morning. The screen may put
them side by side; `PortfolioSummary` must not add them, and no field called
"total profit" exists.

### 2.6 The value series, for the chart

The spec asks for historical valuation and says not to fabricate it. There is
nothing to fabricate: the holdings as of any date are derivable from the
transactions, and the rate for that date is a row in `gold_rates`.

```sql
CREATE FUNCTION public.portfolio_value_series(p_days int)
RETURNS TABLE (on_date date, market_value_pkr numeric, cost_basis_pkr numeric)
```

One row per **published** rate date in the window, which is the honest grain:
the shop is shut on Fridays and does not publish daily, so a day with no board
has no value and gets no point. `src/lib/rate-trend.ts` already plots a series
with gaps.

Rules:

- The series starts at the later of (the window's start) and (**the first date
  for which there is both a holding and a published rate**). It never starts
  earlier than 2026-08-17, because that is where `gold_rates` begins.
- Each point values _the holdings as they stood on that date_ at _that date's
  published rate for each purity_ — not today's holdings at historical rates,
  which is the easy mistake and makes a purchase look as though it had always
  been there.
- A holding whose purity has no row for that date (21K and 18K after 28 August
  2026, for every date) is derived from that date's Pathor by the same rule
  `sellingRateFor` uses, and the series carries a flag saying some points are
  estimates.
- The window list offered to the screen is **7d, 30d, 3m, and "since the board
  began"** — `TREND_WINDOWS` in `src/lib/rate-trend.ts` is already
  `[7, 30, 90, 0]`, so this is the existing list unchanged. 6m and 1y are added
  when `gold_rates` reaches back that far (February and August 2027), not before.

**"My return" vs "the gold price moved".** The series returns both market value
and cost basis, and the screen draws them as two lines. The gap between them is
the customer's return; the slope of the top line is the market. They are
different questions and the chart should answer both without a legend essay —
cost basis is a step function, market value is not, and the shapes alone say it.

---

## 3. API / RPC surface

### 3.1 Reads go through RLS, not through RPCs

Following the ledger exactly: the screens select from the tables and the policies
decide what exists. `fetchMyLedger()` in `src/lib/customers.ts` does not even
filter by `customer_id`, and the comment explains why — _"adding a filter here
would suggest the query is what keeps one customer out of another's book, and a
reader who believes that might one day feel free to change it."_ The portfolio
reads do the same.

```ts
// src/lib/portfolio.ts
fetchMyPortfolio(): Promise<PortfolioRecord | null>
fetchMyPortfolioTransactions(): Promise<PortfolioTransaction[]>
fetchMyPortfolioAudit(limit?: number): Promise<AuditEntry[]>
```

All three through the `untyped` handle the ledger uses, because these tables will
be newer than the generated `Database` type, which the platform regenerates and
which must not be hand-edited.

### 3.2 Writes go through RPCs, because they have invariants

| RPC                                 | why it cannot be a plain insert                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `portfolio_ensure()`                | creates the caller's portfolio row on first use; must not let a caller name a user id                             |
| `portfolio_add_purchase(...)`       | nothing to serialise, but goes through an RPC for symmetry and to return the recomputed summary in one round trip |
| `portfolio_record_sale(...)`        | **must** lock the portfolio and re-check "not more than you hold" inside the transaction (§4.2)                   |
| `portfolio_edit_transaction(...)`   | an edit can turn a valid book into one where a sale exceeds its holding; the whole book must be re-validated      |
| `portfolio_delete_transaction(...)` | same, plus the audit row                                                                                          |
| `portfolio_value_series(days)`      | the series of §2.6                                                                                                |
| `portfolio_usage_summary()`         | the admin aggregate (§5.4)                                                                                        |

Every one is `SECURITY INVOKER` except `portfolio_usage_summary`, and every one
derives the portfolio from the caller's own sign-in rather than taking it as an
argument. **No write RPC accepts a `portfolio_id`.** A function that takes one
is a function somebody will eventually call with somebody else's.

**As built, only two of these exist: `portfolio_ensure()` and
`portfolio_usage_summary()`.** The purchase, sale, edit and delete RPCs were
replaced by ordinary table writes under the policies in §5.3. The
"not more than you hold" rule moved into a trigger (§4.2), which enforces it
whichever path a write takes. A new screen therefore cannot skip it.
`portfolio_value_series` is still to be built, at Stage 6.

Returning the recomputed summary from each write means the screen never has to
guess what changed, and never shows a figure it computed optimistically before
the server agreed.

### 3.3 Error shapes

Each refusal is a named error the UI can translate, not a Postgres message shown
raw:

- `portfolio.no_session` — not signed in (a ledger is no longer required)
- `portfolio.oversell:<purity>:<grams>` — selling more of that purity than is
  held; the message names the purity and how far over the sale went, so the
  form can show both
- `portfolio.future_date`
- `portfolio.bad_purity` — not a gold purity the shop can price
- `portfolio.no_rate` — the board could not be read

`src/lib/strings/ledger.ts` already has `ledgerProblem(message, lang)`, which
turns a thrown message into words in the right language. Extend that pattern
rather than adding a second one.

---

## 4. Server-side validation and concurrency

### 4.1 The guard trigger

A `BEFORE INSERT OR UPDATE` trigger on `gold_portfolio_transactions` that:

1. **Refuses a future date.** `happened_on > (now() AT TIME ZONE 'Asia/Karachi')
::date` — a CHECK cannot do this because the expression is not immutable, and
   a date in the future sits at the top of the list looking like fact.
2. **Pins `portfolio_id`.** On UPDATE, refuses any change to it. There is no
   legitimate reason to move a transaction between portfolios, and one mistake
   hands a customer another's purchase. Same shape as `customers_guard_link`,
   and deliberately **not** `SECURITY DEFINER` for the same reason that one is
   not: `current_user` inside a definer function is the function's owner, which
   would make the test always pass.
3. **Stamps `updated_at`.**

### 4.2 "Two taps cannot race"

The spec asks for the balance to be updated server-side so two taps cannot race.
There is no stored balance to race on — holdings are derived — but the
**invariant** can still be violated by two concurrent sales that each pass the
check against the same starting holding. Postgres' default `READ COMMITTED` does
not prevent it: neither transaction sees the other's uncommitted insert.

This plan first put the check inside a `portfolio_record_sale` RPC. **As built
in #268 it is a trigger** that runs `AFTER INSERT OR UPDATE OR DELETE` on
`gold_portfolio_transactions`, so the rule holds whichever way a write arrives.
For every purity the statement touched, in order:

```sql
-- 1. Serialise every write to this portfolio on one row.
PERFORM 1 FROM public.gold_portfolios WHERE id = v_portfolio FOR UPDATE;

-- 2. Re-derive the holding as the table now stands. AFTER, so the new row
--    is already counted and NEW needs no arithmetic of its own.
SELECT COALESCE(SUM(t.signed_weight_g), 0) INTO v_grams
FROM public.gold_portfolio_transactions t
WHERE t.portfolio_id = v_portfolio AND t.purity = v_purity;

-- 3. Refuse, naming the purity and the shortfall. Raising rolls the whole
--    statement back, so nothing is left half-written.
IF v_grams < -0.0005 THEN
  RAISE EXCEPTION 'portfolio.oversell:%:%', v_purity, -v_grams;
END IF;
```

`AFTER` is what keeps it short. A `BEFORE` trigger would have to add the new
row's own weight on insert and leave out the old row on update. But an updated
row keeps its id, so leaving out "the old row" would leave out the new one too,
and a `BEFORE` trigger cannot see a `DELETE` at all.

`FOR UPDATE` on the parent row is what makes steps 2–4 atomic with respect to
every other write to the same portfolio, without touching anyone else's. A
second tap blocks until the first commits, then re-derives and is refused. This
is why `gold_portfolios` is a table.

Edits and deletes go through the same trigger. When an update moves an entry to
a different purity, both purities are re-checked. So an edit that cuts an early
purchase until a later sale is more than was held **is** refused.

**What it does not check is order.** It re-checks the total of each purity, not
its history. A sale dated before the purchase that covers it is accepted,
because the totals still balance. `src/lib/portfolio.ts` reads the book in date
order and reports that case as `inconsistent`, so a screen can show it rather
than silently drawing a negative balance. Refusing it in the database would
mean replaying the whole book on every write, and the date check alone does not
justify that cost.

### 4.3 The audit trigger

`AFTER INSERT OR UPDATE OR DELETE … FOR EACH ROW`, `SECURITY DEFINER` with
`SET search_path = public, pg_temp`, writing `to_jsonb(OLD)` and `to_jsonb(NEW)`
into `gold_portfolio_audit` with `auth.uid()`.

`AFTER`, so a row that failed its own constraints leaves no record of having
existed, and the audit row rolls back with the change if the transaction does —
which is what keeps the log honest rather than merely full.

**No exception handler.** The notifiers swallow their failures on purpose; an
audit trail must not, for the reason `log_gold_rate_change` gives at length.

---

## 5. Auth and RLS

### 5.1 Identity

**As built: the sign-in itself, `auth.uid()`.** This section originally named
`current_customer_id()`, which would have made a ledger row a requirement for
having a portfolio. The owner opened the feature to everybody, so the identity
is now one new `SECURITY DEFINER` function, `current_portfolio_id()`. It returns
the caller's portfolio, or `NULL` if there is no session or no portfolio has
been opened yet, and it never goes through the ledger.

A ledger customer still signs in with the mobile number and PIN the shop gave
them. Anybody else signs up with a number and PIN of their own, in a separate
address space (#269; audit §2.3).

### 5.2 Grants

```sql
ALTER TABLE public.gold_portfolios              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gold_portfolio_transactions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gold_portfolio_audit         ENABLE ROW LEVEL SECURITY;

-- Revoke BEFORE granting. Supabase's ALTER DEFAULT PRIVILEGES hands anon,
-- authenticated and service_role ALL on every new object; the silver migration
-- records finding authenticated holding all seven privileges on a view that had
-- only ever been GRANT SELECT'd.
REVOKE ALL ON public.gold_portfolios             FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gold_portfolio_transactions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gold_portfolio_audit        FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE                   ON public.gold_portfolios             TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE   ON public.gold_portfolio_transactions TO authenticated;
GRANT SELECT                           ON public.gold_portfolio_audit        TO authenticated;
```

`anon` gets nothing at all, as with `customers`. The audit table gets **no
write privilege to any API role** — only the trigger writes it.

### 5.3 Policies

As built in #268. Each lookup is wrapped in `(SELECT …)`, so it runs once per
statement instead of once per row.

```sql
-- gold_portfolios: your own row, and only yours. Compared against auth.uid()
-- directly; current_portfolio_id() would recurse into this same table.
CREATE POLICY "A signed-in person may read their own portfolio"
  ON public.gold_portfolios FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid()));

CREATE POLICY "A signed-in person may change their own portfolio settings"
  ON public.gold_portfolios FOR UPDATE TO authenticated
  USING (auth_user_id = (SELECT auth.uid()))
  WITH CHECK (auth_user_id = (SELECT auth.uid()));

-- No INSERT policy: portfolio_ensure() creates the row, so nobody can create
-- one for somebody else. No DELETE policy: a portfolio goes when its sign-in
-- does, through CASCADE.

-- gold_portfolio_transactions: the rows under your own portfolio.
CREATE POLICY "A signed-in person may read their own portfolio entries"
  ON public.gold_portfolio_transactions FOR SELECT TO authenticated
  USING (portfolio_id = (SELECT public.current_portfolio_id()));

CREATE POLICY "A signed-in person may file their own portfolio entries"
  ON public.gold_portfolio_transactions FOR INSERT TO authenticated
  WITH CHECK (portfolio_id = (SELECT public.current_portfolio_id()));

CREATE POLICY "A signed-in person may correct their own portfolio entries"
  ON public.gold_portfolio_transactions FOR UPDATE TO authenticated
  USING (portfolio_id = (SELECT public.current_portfolio_id()))
  WITH CHECK (portfolio_id = (SELECT public.current_portfolio_id()));

CREATE POLICY "A signed-in person may remove their own portfolio entries"
  ON public.gold_portfolio_transactions FOR DELETE TO authenticated
  USING (portfolio_id = (SELECT public.current_portfolio_id()));

CREATE POLICY "A signed-in person may read their own portfolio audit"
  ON public.gold_portfolio_audit FOR SELECT TO authenticated
  USING (portfolio_id = (SELECT public.current_portfolio_id()));
```

Two things to notice, both deliberate:

- **`USING` and `WITH CHECK` are both present on UPDATE.** `USING` decides which
  rows can be reached; `WITH CHECK` decides what they may become. With only the
  first, a customer could update a row of their own and set `portfolio_id` to
  somebody else's. (The guard trigger refuses that too — two locks on the same
  door, because this is the door.)
- **There is no `OR public.is_admin()` anywhere above.** Every other policy in
  this schema has one. This is the departure the audit (§6.3) asks the owner to
  agree to, and it is what makes "admin sees aggregates only" true in the
  database rather than in a screen.

### 5.4 The admin aggregate

```sql
CREATE FUNCTION public.portfolio_usage_summary()
RETURNS TABLE (
  portfolios        bigint,
  active_portfolios bigint,   -- at least one transaction
  entries           bigint,
  entries_30d       bigint,
  total_grams       numeric,
  purities          jsonb     -- {"22K": 14, "24K": 3} — counts, not customers
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ ... $$;

REVOKE ALL ON FUNCTION public.portfolio_usage_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portfolio_usage_summary() TO authenticated;
```

Its first statement is `IF NOT public.is_admin() THEN RAISE EXCEPTION … END IF;`
(so it is a plpgsql function rather than the `sql` sketched above). It returns
**no identifier of any kind, no name, no phone, and no per-person figure** — counts and
sums only. This is the one place in this schema where `SECURITY DEFINER` is the
privacy-preserving choice: the definer rights exist precisely so that the
underlying rows stay unreachable while a total is not.

`total_grams` is deliberately a single number across every portfolio. A
per-person grams column would be a per-person portfolio with extra steps.

---

## 6. Testing strategy

### 6.1 Unit tests — `src/lib/portfolio.test.ts`

vitest from the repository root, beside the 758 that already pass. Every one of
these is a case the audit or §2 identified as a way to be silently wrong.

**Conversions, both ways**

- `toGrams(1, "tola") === 11.6638`; `toTola(11.6638) === 1`
- round-trip at a milligram and at 857 tola (the CHECK's ceiling)
- `pureGrams(10, 22)` is `9.1666…`, and `pureGrams(10, 24)` is `10`

**Purity-adjusted valuation**

- 22K is valued at the **published** 22K row, not at `24K × 22/24`. Pin the
  15 December board as a fixture: 24K 405,000, Pathor 399,000, 22K 365,800, and
  assert the 22K valuation uses 365,800 — the test that would have caught the
  1.46% error.
- 23.65K is valued at the published Pathor row, and is **not** treated as 24K.
- 21K is derived from Pathor (`round100(399000 × 21/24)`) and comes back with
  `derived: true`.
- 999, 925 and "25K" are refused, not priced.
- A tola input and the equivalent gram input value to the same rupee, because
  `metalValue` prices off the unit typed in.

**Purchase cost**

- `total_cost = amount_paid + making + other`
- `amount_paid` is **not** forced to `weight × rate`: a purchase where the
  customer paid a round Rs 500,000 for gold worth Rs 503,200 stores both, and
  the basis uses what was paid.
- zero making and zero other charges are the default and do not become `NaN`

**Weighted-average basis**

- two purchases of one purity at different rates give the weighted average, not
  the arithmetic mean
- a purchase with making charges raises the average cost per gram above the
  rate paid for the metal
- pools are per purity: buying 22K does not move the 24K average

**Partial sales**

- selling half reduces grams by half and basis by half
- selling all of it leaves grams and basis at exactly zero, not at 1e-15
- three successive partial sales sum to the same realised figure as one full
  sale at the same prices
- the `share` is taken before the subtraction (a full sale allocates the whole
  basis)

**Realised and unrealised**

- realised on a sale is `proceeds − allocated basis`, and a sale at the purchase
  rate with making charges in the basis is a **loss** — the case that will look
  wrong to a reader and is right
- unrealised is `market value − remaining basis`, and is `undefined` when the
  board cannot be read, never `0`
- `returnPct` is `undefined` when the basis is zero
- no function anywhere returns realised + unrealised

**Several purchases, several purities**

- a book of six purchases across 24K, 23.65K and 22K with two partial sales:
  one fixture, asserted field by field, as the ledger's own test does against a
  fixture of real stored signs

**Invalid input**

- an unreadable amount makes the total `NaN`, not a total missing a row
  (`toPaisa` / `toMilligrams` semantics)
- a negative or zero weight, a future date, a purity the regex cannot read, and
  a rate of zero are each refused by name

**Missing rate**

- no snapshot → summary with `marketValuePkr: undefined`
- `FALLBACK_SNAPSHOT` → the same, because it has no `date`
- a holding in a purity the board cannot price at all increments `unpriced`,
  the way `zakatFor` already does

**The series**

- starts at the first date with both a holding and a rate, never earlier than
  2026-08-17
- has no point on a day the shop did not publish
- values each point at _that date's_ holdings, not today's
- flags a window containing derived rates

### 6.2 RLS tests, with two real accounts

Not a unit test — a script run against a Supabase branch or a scratch project,
checked in under `scripts/`, in the shape of the existing checks there. Two
accounts of **different kinds**: one ledger customer created through
`customer-accounts` (`create`), and one person who signed up through
`signUpPortfolio` (#269). Plus one admin and one anonymous client. Using the two
kinds is deliberate: a test with two ledger customers would never exercise the
path that most new users will take.

| as                | action                                      | expected                                                                                  |
| ----------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| anon              | select `gold_portfolio_transactions`        | **0 rows / permission denied**                                                            |
| anon              | call any portfolio RPC                      | denied                                                                                    |
| customer A        | select own transactions                     | A's rows                                                                                  |
| customer A        | select with `.eq("portfolio_id", B)`        | **0 rows** (the policy, not the filter)                                                   |
| customer A        | insert naming B's `portfolio_id`            | **refused** by `WITH CHECK`                                                               |
| customer A        | update own row, setting `portfolio_id` to B | **refused** by `WITH CHECK` **and** by the guard trigger — test both by disabling neither |
| customer A        | update B's row                              | 0 rows affected                                                                           |
| customer A        | delete B's row                              | 0 rows affected                                                                           |
| customer A        | insert into `gold_portfolio_audit`          | **no privilege**                                                                          |
| customer A        | update or delete an audit row               | **no privilege**                                                                          |
| customer A        | select own audit                            | A's changes                                                                               |
| customer A        | select B's audit                            | 0 rows                                                                                    |
| customer A        | `portfolio_usage_summary()`                 | **refused** (not an admin)                                                                |
| admin             | select `gold_portfolio_transactions`        | **none of A's or B's rows** — the departure from the house pattern, asserted              |
| admin             | `portfolio_usage_summary()`                 | totals, and **no identifier column in the result**                                        |
| self-made account | select `customers`                          | **0 rows** — a portfolio sign-in reaches no ledger                                        |
| archived customer | select own transactions                     | **their own rows** — archiving the ledger does not close the portfolio                    |

The archived case reverses what this plan first said. `current_customer_id()`
filters `archived_at IS NULL`, but the portfolio no longer goes through it, so a
customer whose ledger the shop has closed keeps their own gold record. That is
intended: their gold is not the shop's to close. It should be proved rather than
assumed, like everything else in this table.

The admin row says "none of A's or B's rows", not "0 rows", because an admin who
uses the feature now has a portfolio of their own.

### 6.3 Concurrency

A script, not a unit test, because it needs two sessions:

- Open two clients as the same person holding 10 g of 22K. Insert a 10 g sale
  from both at once. **Exactly one succeeds**; the other fails with
  `portfolio.oversell:22K:10`.
- The same with 6 g and 6 g: one succeeds, one is refused.
- Two concurrent _purchases_ both succeed (the lock serialises them; it does not
  reject them).
- A sale in one session and an edit lowering the matching purchase in the
  other: the second blocks, then re-checks and is refused if the total would
  go below zero.

Run it 50 times in a loop. A race that fails one time in twenty is a race.

### 6.4 Offline

The portfolio is not cached (§1.3 of the audit). The tests are therefore about
_saying so_, not about stale figures:

- airplane mode on the dashboard → "could not reach the shop", with the rate
  board's last-seen date shown as context and **no value figure**
- a write attempted offline → the form keeps what was typed and says it was not
  saved; nothing is queued, because a queued financial write that lands three
  days later with a stale rate is worse than a refused one
- coming back online → one refresh, no duplicate rows

### 6.5 What is checked by hand before each release

Following the project's existing practice: the Urdu reading of every new string
on a real phone in RTL, dark mode on both the dashboard and the forms, the
share card and the PDF opened on a phone (the WebView has no `navigator.share`,
so `mobile/app/src/lib/share.ts` is the path), and the five bottom tabs
unchanged.

---

## 7. UI structure

Four screens in the app, reached from the drawer. The bottom bar stays at five
tabs.

### 7.1 `PortfolioScreen` — the dashboard

In order down the page, figures first:

1. **Headline**: current market value, with the unrealized figure and return %
   beneath it, coloured by sign. The word **"estimate"** when any pool's rate was
   derived; the word **"—"** and a short line when the board could not be read.
2. **The rate it was valued at**, with `formatRateStamp(snapshot)` and, when the
   board is not today's, `rateAgeNote(snapshot)`. Both exist.
3. **Three figures side by side**, the way the ledger's balance card does its
   three equal parts: total holdings (grams, tola underneath), total cost, and
   realised to date.
4. **The chart** — `src/lib/rate-trend.ts`'s geometry, two lines (market value
   and cost basis), the window chips from `TREND_WINDOWS`.
5. **Holdings by purity** — one row per pool: purity, grams, average cost per
   gram, current value, unrealized. A derived rate carries a small mark.
6. **Recent transactions** — five rows, then "all".
7. **Quick actions** — four `AppButton`s: add purchase (`primary`), record sale
   (`quiet`), transactions (`quiet`), analytics (`quiet`).

No explanatory paragraphs. One-line warnings only — the owner's standing
preference, and the reason the "why is my realised figure negative" explanation
is one line beside the figure and not a card of its own.

### 7.2 `PortfolioEntryScreen` — add purchase / record sale

One screen, two modes, because the fields are nearly the same and two screens
would be two forms to keep in step.

Fields in the order the spec asks for them: date, weight, unit (gram/tola),
purity, rate, rate unit (per gram/per tola), amount paid, making charges, other
charges, counterparty, notes.

- **The board's rate prefills the rate box** and is marked as the board's, the
  way the admin's entry form does it with `boardRateFor`. A typed rate overrides
  it, and the board's figure stays visible beside it so the difference is seen.
  This is the existing pattern, not a new one.
- **The computed gold value shows live beneath the amount-paid box**, and a
  difference is shown, not flagged as an error.
- **On a sale, the held figure for the chosen purity is shown under the weight
  box**, and the weight box is capped at it. The server refuses anyway (§4.2);
  the cap is so the customer does not have to find out that way.
- Every number box is `--radius-field`, every button is `AppButton`.

### 7.3 `PortfolioTransactionsScreen`

List, newest first. Search over counterparty and notes. A date filter. A row
opens a detail sheet — pushed history entry, like `PiecesScreen`'s piece — with
edit and delete. Delete is behind a confirmation that says the figure and that
the entry will be kept in the audit. PDF and JPG export via
`renderStatementCard` / `renderStatementPdf`, which already exist and which the
ledger already shares.

### 7.4 `PortfolioAnalyticsScreen`

The windows the data supports. Investment growth (the two lines again, larger),
total bought and sold in grams and rupees, holdings, average purchase price,
market value, realised and unrealised **in separate blocks that are never
added**, and the historical valuation series. A line at the foot naming the
earliest date the series can reach.

### 7.5 Admin

One tile on `src/routes/admin/customers.tsx` reading
`portfolio_usage_summary()`: how many customers use it, how many entries, how
much gold is tracked in total, the purity spread. No names, no links, no drill-in
— there is nothing to drill into, by design.

---

## 8. What this plan does not do

Stated so the owner is not surprised by an absence:

- ~~**No self-registration.**~~ **Superseded.** The owner opened the feature to
  everybody, and #269 adds a sign-up in its own address space. What this plan
  still does **not** do is verify a number: there is no one-time code. Audit
  §2.3 covers that, and the chance of one person ending up with two accounts.
- **No silver.** The spec asks for a gold portfolio. The schema above would
  extend to silver the way the ledger did, but 999's rate history has the same
  four-month limit and the valuation ladder is different (silver is quoted per
  gram in practice). A later decision.
- **No portfolio-threshold or weekly-summary notification.** Audit §8: the first
  needs a device-to-customer link that `push_devices` was built to avoid, the
  second needs a scheduler that is not installed.
- **No `portfolio_snapshots` table.** §1.1.
- **No website screens in the first build.** `src/lib/portfolio.ts` is written so
  they are a layout exercise later, not a second implementation.
- **No change to `customer_transactions`, its policies, `gold_rates`, or its
  trigger.** The only touch on the rate side is a purity→rate helper that carries
  the `derived` flag. The 20K read in audit §3.5(a) went out as its own PR,
  ahead of this feature and reviewable on its own. The 22K question in §3.5(a′)
  the owner has since settled — it is the kaat, so `buyingRateFor` stays as it
  is — and it never reached this feature, which values on the selling side.
