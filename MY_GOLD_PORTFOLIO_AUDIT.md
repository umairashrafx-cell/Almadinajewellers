# My Gold Portfolio — audit of what is already here

Stage 1 of two. This document reports what this repository and this Supabase
project actually contain today, and what a customer-facing gold investment
tracker would have to fit into. It proposes nothing that is not grounded in a
file or a row that was read while writing it. The design itself is in
`MY_GOLD_PORTFOLIO_TECHNICAL_PLAN.md`.

No code was changed, no table was created and no migration was applied.

---

## 0. The four decisions the owner has to make

Everything else in this document is detail. These four are the ones where the
codebase does not decide for us, and where picking wrong costs a rebuild.

**All four were answered on 17 December.** Each answer sits under its question.
One of them went against this document's recommendation, and the rest of the
audit has been brought in line with it.

1. **Is a portfolio user the same person as a ledger customer?**
   The shop already has customer sign-in, and it only exists because the shop
   creates each account at the counter and hands over a PIN. A portfolio for
   "any registered customer" therefore means _any customer the shop has written
   down_, not anyone who downloads the app. If the owner wants strangers to
   track their own gold, that is a self-registration feature with its own abuse
   surface, and it is a bigger job than the portfolio itself. **Recommendation:
   reuse `customers`.** See §2.

   **Answer: everybody, which is not what this document recommended.** A
   portfolio belongs to the sign-in (`auth.users.id`), not to a row in
   `customers` (#268). Anybody without a ledger account signs up in an address
   space of their own, which can never collide with the addresses the shop
   creates at the counter (#269). The warning above held: a sign-up brought an
   abuse question of its own. It was answered by keeping that address space
   separate, and by having the server open those accounts, with a limit on how
   fast (#269). Both costs of that choice are written up in §2.3.

2. **Which rate decides what a holding is worth?**
   The shop publishes three gold rates it sells at (24K, 23.65K Pathor, 22K) and
   one it buys at (20K). The board rate is what the shop _sells_ for; the 20K
   buy-back is what a customer would actually _receive_. On 15 December those
   are Rs 405,000 and Rs 332,600 per tola — an 18% gap. "Current market value"
   on a portfolio dashboard is a different number depending which one is meant,
   and the honest answer to "what is my gold worth to me" is the lower one.
   See §3.4.

   **Answer: the board rate**, through `sellingRateFor`. Nothing calls it a
   figure the customer could actually get for their gold.

3. **How far back may the charts go?**
   `gold_rates` begins on 2026-08-17 and holds 110 published days. 23.65K and
   20K begin 2026-08-28. There is no 1-year history and no all-time history to
   chart, and there never will be for dates before August 2026. Offering a "1y"
   tab that silently plots four months is the kind of thing this codebase has
   been careful not to do. See §3.3.

   **Answer: §3.3's recommendation.** For the questions the owner did not
   answer directly, the owner asked that this document's recommendations be
   used. No chart has been built yet, so this first applies at Stage 6.

4. **Do shop staff see individual portfolios?**
   Every other table in this schema reads `USING (own row OR is_admin())`. The
   spec says admin gets aggregates only. Those two cannot both be true. If the
   portfolio tables get the house policy, the owner and the second admin can
   read every customer's holdings. Breaking the house pattern deliberately, for
   this feature only, is the right call — but it is a departure, and the cost is
   that the shop can no longer help a customer who has muddled their own
   numbers. See §6.3.

   **Answer: no `is_admin()` branch**, as recommended, and #268 builds it that
   way. One limit of that is now written down too: the policies keep staff out
   of the panel and the API, but not out of a PIN reset (§6.3).

---

## 1. The architecture, as it is

### 1.1 Two halves, one `src/`

- **Website** — TanStack Start + React + Vite + Tailwind v4, in `src/`. Routes
  are files under `src/routes/`. Deployed from `master` by Vercel to
  almadinajeweller.com. Server-rendered; `src/lib/i18n.ts` forces English on the
  server so the crawler and the CDN see one page.
- **App** — a second React app in `mobile/app/`, wrapped by Capacitor 8,
  published as `com.almadinajeweller.app`. It imports the website's `src/`
  through the `@/` alias (`tsconfig.mobile.json`), so **shared logic lives on
  the website side and both halves call it**. `mobile/app/src/lib/weight.ts`
  importing `TOLA_IN_GRAMS` from `@/lib/rates` is the pattern.

The practical consequence for this feature: **every number the portfolio
computes belongs in `src/lib/`, not in `mobile/app/src/lib/`.** Only the screens
go in the app.

### 1.2 The app has no router

`mobile/app/src/App.tsx` renders one of thirteen screens named by
`mobile/app/src/lib/views.ts`, chosen from `window.history.state`. Android's
back button _is_ the WebView's history, so a screen change is a
`history.pushState({ view })`. Adding a screen means:

- a string in `VIEWS` (`mobile/app/src/lib/views.ts`),
- a `{view === "…" && <Screen/>}` line in `App.tsx`,
- a row in `DRAWER` (`mobile/app/src/components/SideDrawer.tsx`).

The bottom bar is exactly five tabs — home, rate, pieces, saved, custom — and
`App.tsx` says in comments why: "Five across a 360px phone leaves seventy-two
pixels a tab." **The portfolio cannot become a sixth tab without taking one
out.** It belongs in the drawer, beside "Mera hisaab", which is where the ledger
already lives.

### 1.3 Caching, and the one thing that is deliberately not cached

`mobile/app/src/lib/cache.ts` keeps the rate board, the catalogue, saved pieces
and the international board in Capacitor `Preferences` (not `localStorage` — the
bundled screens are `https://localhost` and the website is
`www.almadinajeweller.com`, two different origins).

`mobile/app/src/screens/AccountScreen.tsx` caches **nothing**, on purpose:

> Not kept on the phone, unlike the rate board and the saved pieces. Those are
> public figures and a stale one is still worth having; a balance is the
> opposite […] So this screen asks the database or says it cannot.

A portfolio is the same class of data. "Offline" for this feature means _the
screen says it cannot reach the shop_, not _the screen shows last week's
figures_. The rate board behind it **is** cached, so the screen can honestly say
"your holdings need a connection; the board you last saw was set on …".

### 1.4 Conventions worth not fighting

- Money columns are `numeric`, never float: `amount_pkr numeric(12,2)`.
- Balances are **derived, never stored**. `customer_transactions` has no balance
  column and the migration explains at length why.
- Signs come from the database as `GENERATED ALWAYS … STORED` columns, so no
  client can hold a different opinion about direction.
- Rupee arithmetic in TypeScript runs in integer paisa (`toPaisa` in
  `src/lib/customers.ts`); weights run in integer milligrams (`toMilligrams`).
  Both return `null` on unreadable input and the callers propagate `NaN` rather
  than silently dropping a row.
- Tests are vitest from the repository root; the baseline is 758 passing across
  42 files.
- Lint only your own files: the repo is CRLF on disk and prettier wants LF, so a
  whole-repo lint reports tens of thousands of false errors.

---

## 2. The customer login ledger — the most important finding

### 2.1 What exists

Three migrations, all applied to production:

| file                                          | what it added                                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `20261202171135_customer_ledger.sql`          | `customers`, `customer_transactions`, `current_customer_id()`, the `customer_balances` view, all RLS |
| `20261203141500_customer_gold_ledger.sql`     | `gold_category`, `purity`, `weight_g`, `signed_weight_g`, the gold balance                           |
| `20261203190000_customer_silver_and_sale.sql` | silver kinds, `signed_silver_g`, and the redefinition of `purchase`                                  |

`customers`: `id`, `name`, `phone` (normalised, `^92[0-9]{9,12}$`, unique),
`auth_user_id` (unique, FK to `auth.users`, `ON DELETE SET NULL`), `note`,
`created_at`, `created_by`, `archived_at`.

`customer_transactions`: `id`, `customer_id`, `kind`, `amount_pkr numeric(12,2)`,
`signed_amount_pkr` (generated), `happened_on date` (defaults to the Karachi
date, not UTC), `description`, `gold_category`, `purity`,
`weight_g numeric(10,3)`, `signed_weight_g` (generated), `signed_silver_g`
(generated), `created_at`, `created_by`.

Eleven kinds, in `LEDGER_KINDS` (`src/lib/customers.ts`) and mirrored by the
table's CHECK: `sale`, `purchase`, `charge`, `deduction`, `payment`, `payout`,
`discount`, `gold_in`, `gold_out`, `silver_in`, `silver_out`. Note that
`purchase` means **the shop bought, from the customer** — the silver migration
moved it to the credit side and refused to run if a single row still carried the
old meaning.

Live data, read from the project on 16 December 2026: **4 customers, 8
transactions.** The ledger is in production and barely used yet.

### 2.2 How a customer authenticates today

Read `src/lib/customers.ts` before designing anything that signs anybody in.

- The customer types a **mobile number and a six-digit PIN**.
- The PIN is a **Supabase Auth password**. It is not in the schema at all.
- Auth wants an email, so the number becomes
  `<92XXXXXXXXXX>@customers.almadinajeweller.com` — a subdomain with no MX
  record. The customer never sees it. `CUSTOMER_EMAIL_DOMAIN` is load-bearing:
  changing that string orphans every account created before the change.
- **The shop creates every account.** `supabase/functions/customer-accounts`
  (Deno, service-role, gated on `is_admin()` through the caller's own token) has
  three actions: `create`, `set-pin`, `delete`. There is no self-registration
  anywhere in this codebase. (That was true when this audit was written. #269
  adds one for the portfolio only: the `portfolio-signup` Edge Function, which
  opens accounts in their own address space behind a rate gate; see §2.3.)
- The customer can change their own PIN (`changePin` → `auth.updateUser`).
- Every sign-in failure says the same thing, on purpose, so the form cannot be
  used to ask whether a given person banks here.
- `src/hooks/use-customer-session.ts` answers in four states: `loading`,
  `signed-out`, `no-ledger`, `ready`. `no-ledger` is what an admin signing in
  looks like, and what an archived account looks like.

**Sessions do not cross the two origins.** A customer signed in on the website is
not signed in in the app, because the session lives in each origin's
`localStorage`. That is already true of "Mera hisaab" and is not a new problem,
but it means a portfolio opened in the app needs its own sign-in there.

### 2.3 Where My Gold Portfolio overlaps the ledger — and where it must not

This is the question the task called the most important one in the audit, so
here is the plain answer.

**They are the same identity and two different books.**

|                       | Mera hisaab (`customer_transactions`)                                                    | My Gold Portfolio                                        |
| --------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| whose record is it    | the **shop's** record of this customer                                                   | the **customer's own** record                            |
| who writes it         | the shop only. There is deliberately no customer INSERT/UPDATE/DELETE policy of any kind | the customer                                             |
| what it measures      | what the customer owes the shop, and what metal the shop is holding for them             | what gold the customer owns, wherever they bought it     |
| the gold figure means | grams the shop is physically holding (`gold_in` − `gold_out`)                            | grams the customer owns — at home, in a locker, anywhere |
| is it money           | yes — a debt, settled at the counter                                                     | no — an asset valuation, settled nowhere                 |

The overlap is the **person**, but only for some people. This audit
recommended reusing `customers.auth_user_id`, `current_customer_id()` and the
PIN sign-in, and hanging the portfolio's rows off `customers.id`. **On 17
December the owner decided otherwise: the portfolio is for everybody**, not
only for the people the shop has written down. So:

- **A portfolio belongs to a sign-in**, `auth.users.id`, and never asks whether
  the person is a ledger customer (#268). A ledger customer still has one
  sign-in that opens both books. Somebody without a ledger account has one
  sign-in that opens the portfolio and nothing else.
- **A person without a ledger account signs up for themselves**, with a mobile
  number and a PIN, at `<number>@portfolio.<the shop's domain>` (#269). They
  can never land at the ledger's `<number>@customers.…`. If both used the same
  address space, a stranger could register a number that is not theirs and hold
  the address the real owner is given at the counter later. The shop's account
  creation would then fail for a customer standing in front of it, or, if it
  were ever changed to reuse an existing sign-in, it would hand the stranger
  somebody else's debt. **The server opens these accounts**, through the
  `portfolio-signup` Edge Function, and not Auth's public sign-up. Public
  sign-up lets the caller choose the address, the ledger's included, so this
  design needs it off.

That choice has two costs, and both were accepted:

- **The number is never verified.** There is no one-time code, because the shop
  has already decided against the second WhatsApp number it would need. A
  person can sign up with a number they do not own. That account reaches its
  own portfolio and nothing of the shop's, so the person who lied is the only
  one who pays for it.
- **One person can end up with two accounts.** A ledger customer who also signs
  up separately gets two portfolios. This cannot be blocked from a browser,
  because "does this number have a ledger account?" is the one question the
  sign-in form must never answer. The sign-up screen will tell anybody with a
  PIN from the shop to sign in instead, and the login form will try the ledger
  address first.

What must **not** be duplicated:

- **Do not add portfolio kinds to `customer_transactions`.** That table's whole
  design rests on "only the shop writes the book" — the migration says a
  customer who could add a payment could write off their own debt. The portfolio
  needs exactly the opposite: only the customer writes it. One table cannot hold
  both policies without the ledger's guarantee becoming a sentence in a comment
  instead of a grant.
- **Do not reuse `gold_in` / `gold_out` for a purchase made at another shop.**
  Those two mean _the shop is holding this metal_. The gold migration spends a
  page explaining the double-counting that follows from blurring that line.
- **Do not show the two gold figures on one screen without naming them.** A
  customer with 10 g at the shop (`gold_in`) and 50 g at home (portfolio) must
  never see "60 g". The ledger screen already leads with the metal when the
  rupees are square (`accountHeadline` in `src/lib/customers.ts`), so this is a
  real collision, and the two screens need different words: _"at the shop"_ vs
  _"what you own"_.

**The one honest piece of plumbing between them:** when the shop sells a piece
to a customer (`kind = 'sale'`, with `purity`, `weight_g` and the working rate
already on the row via `src/lib/entry-pricing.ts`), that row contains everything
a portfolio purchase needs. Offering the customer a one-tap _"add this to my
portfolio"_ on their own ledger row is the only link worth building — and it
should **copy** the figures rather than reference the ledger row, because the
customer may later edit their own copy and the shop's book must not move when
they do.

### 2.4 What the ledger already does that the portfolio should reuse verbatim

From `src/lib/customers.ts`: `toPaisa`, `toMilligrams`, `gramsToTola`,
`formatLedgerPKR`, `formatLedgerGrams`, `formatGramsAndTola`, `standingOf`.
From `src/lib/pkt.ts`: `ledgerDay`. From `src/lib/strings/ledger.ts`:
`kindWord`, `pieceWord`, `weightWords`, `ledgerDayUrdu`.
From `src/lib/share-card.ts` and `src/lib/pdf.ts`: `renderStatementCard`,
`renderStatementPdf` — a 1080×1350 JPG and a hand-written one-page PDF around
it, **with no PDF library in the project**. The spec asks for PDF export; it
already exists in a form this app ships.

---

## 3. The rate system — what is real and what is derived

### 3.1 The table

`gold_rates`: `id`, `rate_date date`, `karat text`, `rate_per_gram_pkr integer`,
`rate_per_tola_pkr integer`, `created_at`, `updated_at`. Unique on
`(rate_date, karat)`. **Publicly readable** (`FOR SELECT USING (true)`, granted
to `anon` and `authenticated`) — the one table in this schema that is.

Note the types: **`integer`, not numeric.** Rates are whole rupees, and
`roundRateToHundred` in `src/lib/rates.ts` puts every published rate on a
hundred: _"A derived rate lands on figures like 442,354 … which is not how a
rate is spoken or written on a board."_

`gold_rate_history` (461 rows) is the append-only audit of every rate change: a
`SECURITY DEFINER` row trigger is the only writer, no API role holds
INSERT/UPDATE/DELETE on it at all, and admins alone may read it. **This is the
pattern the portfolio's own audit trail should copy.**

### 3.2 Which purities have genuine rates

Counted on the project, 16 December 2026:

| karat  | rows | first      | last       | status                                                                   |
| ------ | ---- | ---------- | ---------- | ------------------------------------------------------------------------ |
| 24K    | 110  | 2026-08-17 | 2026-12-15 | **published** — the anchor, typed by the shop                            |
| 23.65K | 102  | 2026-08-28 | 2026-12-15 | **published** — Pathor, derived from 24K in the admin                    |
| 22K    | 110  | 2026-08-17 | 2026-12-15 | **published** — Jewellery                                                |
| 20K    | 102  | 2026-08-28 | 2026-12-15 | **published, but it is the _buy-back_** and is kept off the public board |
| 999    | 102  | 2026-08-28 | 2026-12-15 | published — silver                                                       |
| 925    | 8    | 2026-08-17 | 2026-11-07 | sterling; recorded, not quoted; stale                                    |
| 21K    | 9    | 2026-08-17 | 2026-08-28 | **abandoned**                                                            |
| 18K    | 9    | 2026-08-17 | 2026-08-28 | **abandoned**                                                            |

`GOLD_KARATS = ["24K", "23.65K", "22K"]`, and `RATE_BOARD` adds `999`. The
comment is explicit: _"21K and 18K are gone. They were never rates the shop
quoted — they were derived from 24K to fill a table."_

**So of the five purities the spec asks the purchase form to offer — 24K, 22K,
21K, 20K, 18K — two are genuinely published as selling rates (24K, 22K), one is
published as a buying rate and must not be used as a holding rate (20K), and two
have had no rate for nearly four months (21K, 18K).** Pathor (23.65K), which
_is_ published daily and which the counter's own ledger offers in
`GOLD_PURITIES`, is missing from the spec's list entirely.

### 3.3 The history is four months deep

The earliest row in `gold_rates` is 2026-08-17; 23.65K and 20K start eleven days
later. There are 110 published days. The shop is shut on Fridays and does not
publish every day — `src/lib/reports.ts` already says so: _"this shop has about
eighty published days across ninety calendar ones."_

Consequences the owner should see before the analytics screen is designed:

- **7d, 30d and 3m are fully supported.** 6m becomes supported in February 2027,
  1y in August 2027.
- An "all-time" window means _since 17 August 2026_ and should say so.
- A purchase dated before 17 August 2026 — entirely plausible; the customer may
  have bought gold in 2015 — **has no historical rate in this database at all.**
  Its cost basis is whatever the customer types, which is fine, but it can never
  appear on a "what was it worth then" chart. The chart must start at the
  earliest date for which there is both a holding and a rate, and say where it
  starts.

`src/lib/reports.ts` already solves "what was the rate N days ago" properly:
`ratePriorTo(series, days)` works **by date, not by counting rows back**, and
returns nothing rather than reaching for the oldest row it happens to have.
Reuse it.

### 3.4 How the shop derives an unpublished purity — and why it is not `× k/24`

This is where the spec and the codebase disagree, and the disagreement is worth
1.46% on every 22K holding.

The spec says: _equivalent 24K weight = actual weight × karat / 24_, valued at
the 24K rate.

The shop's own ladder, from `src/routes/admin/rates.tsx` (`deriveFrom24k`) and
`src/lib/rates.ts` (`sellingRateFor`, `buyingRateFor`), is:

```
Pathor (23.65K) = round100(24K    × 23.65 / 24)
Jewellery (22K) = round100(Pathor × 11 / 12)
We buy at (20K) = round100(Pathor × 20 / 24)
anything else   = round100(Pathor × k  / 24)
```

Every unpublished purity is worked from **Pathor, not from 24K**, and
`sellingRateFor` says why: _"Scaling the piece rate instead would quote a
customer more than the shop's own 22K implies."_ Checked against the board of
15 December:

- 24K 405,000 → Pathor `round100(405000 × 23.65/24)` = 399,100; published 399,000
  (the shop typed the round figure).
- Pathor 399,000 → 22K `round100(399000 × 11/12)` = **365,750 → 365,800**, which
  is exactly the published 22K.
- The spec's rule would give 22K = `405000 × 22/24` = **371,250**.

**Rs 5,450 per tola apart, or 1.46% — exactly the ratio `23.65/24`.** On a
customer holding five tola of 22K that is a Rs 27,000 difference in "current
market value", in the direction that flatters the portfolio.

**But the ladder is a button, not a law, and that matters more than the 1.46%.**
`deriveFrom24k` is something the shop may press; most mornings it types the rows
instead. Counted across the 102 days that carry all four gold rows:

| row | days equal to `round100(pathor × k/24)` |
| --- | --------------------------------------- |
| 22K | **24 of 102** (the `× 11/12` form)      |
| 20K | **16 of 102**                           |

Most of the misses are Rs 100–300 — hand-typing, and nothing to correct. The
exception is September 2026, where the 20K row sat about **Rs 5,500 a tola** off
the pathor rule because it was being worked from the piece rate instead
(`24K × 0.35/24 × 20/24 ≈ 5,470`, which is the cluster exactly).

Two consequences for this feature, and they pull in the same direction:
**a published row is always read, never re-derived** — it is what the shop stood
behind that morning, and no formula reproduces it reliably. And **where the
portfolio must derive (21K, 18K, any hallmark), pathor is the right basis but
the result is an estimate in the strong sense** — not "the shop's figure to the
hundred", but "what the shop's own rule would give, if it had used the rule".
§3.5(b) is about labelling that honestly.

The fix is not arithmetic, it is a decision: **the portfolio must value a holding
at the rate the shop itself would quote for that purity**, which is
`sellingRateFor()` — already written, already tested, and already used by the
rate page's calculator, the sell page, the Zakat screen and the counter's own
entry form. Equivalent-24K weight stays as a _display_ figure ("you hold 4.583
tola, which is 4.316 tola of pure gold"), not as a valuation step.

### 3.5 Three live problems in the rate code the portfolio would inherit

**(a) The published 20K row was never read.** Both `sellingRateFor` and
`buyingRateFor` decided "is this purity published?" by testing membership of
`RATE_BOARD`, and 20K is deliberately kept off that board — so both _derived_ it
from Pathor. On 15 December that is `round100(399000 × 20/24)` = **332,500**
against the published **332,600**; through September it was about **Rs 5,500**
out, per §3.4.

That was not harmless. `BuyingRateCard` headlines the published row as "The 20K
rate · paid for jewellery", the sell page's FAQ promises "the calculator on this
page does the same arithmetic", and the calculator beneath it calls
`buyingRateFor` over `SELL_PURITIES`, which includes 20K. A seller who picked
20K was quoted a figure that disagreed with the card directly above it.

**Fixed in its own PR, separately from this feature** — `buyingRateFor` now
reads the published `BUY_KARAT` row. `sellingRateFor` deliberately still
derives, because there is no published 20K _selling_ rate and handing it that
row would quote a buyer the price the shop pays rather than the price it
charges. The portfolio values holdings through the selling side, so it inherits
the derivation and must label 20K as an estimate like any other unpublished
purity — which is the reason §3.2 says 20K should not be offered as a holding
purity at all.

**(a′) The 22K question, asked and answered: it is the kaat, and the code is
right.** On the sell side `buyingRateFor(snapshot, "22K")` returns the
**published 22K board rate** (365,800 on 15 December) to somebody _selling_ 22K
jewellery, while the card above says the shop pays 332,600 — about **10%
apart**. Two readings were defensible from the code: either a 22K seller is paid
the 20K rate and the calculator over-promises, or 22K is the **metal value** and
the haircut is the **kaat**, taken at the counter by `buyingLine` in
`src/lib/counter-calc.ts`.

**The owner settled it on 17 December: the kaat.** The calculator quotes the
metal value of the piece at its own purity, and what the shop actually pays is
that figure less the kaat in rati per tola, which is argued at the counter and
cannot be published as a rate. So nothing changes in `buyingRateFor`, and
`SELL_PURITIES` means the purity the piece tests at, not a rate to look up.

**The one thing the answer left behind is copy, not arithmetic — and it was put
to the owner too, who chose to leave it.** The sell page's FAQ says:
_"Jewellery sold as 22K is bought at the 20K rate … The calculator on this page
does the same arithmetic as an estimate."_ Under the kaat reading the first half
is true as an outcome and the second half is not: a customer who picks 22K sees
365,800 a tola, roughly 10% above the 332,600 that sentence has just led them to
expect, with the difference arriving as a deduction at the counter. The page's
own caveat — _"other deductions may affect the final valuation"_ — covers it,
loosely.

**Both of these are settled, not pending. Do not reopen either.** The 22K rate
is the kaat and `buyingRateFor` is correct as written; the FAQ's wording stands
as it is. A future reader who finds `buyingRateFor("22K")` sitting 10% above the
"we buy at 20K" card beside it is looking at the shop's actual practice, not at
a bug — which is the trap this section exists to spring shut.

None of it reaches the portfolio, which values on the selling side.

**(b) There is no estimate flag on the rate a screen shows.** The mechanism
exists — `boardRateFor()` in `src/lib/entry-pricing.ts` returns
`{ karat, perTola, derived }` and the admin's entry form prints the word on
screen — but `sellingRateFor()` itself returns a bare `MetalRate` with no
indication of whether it was published or worked out. The portfolio needs the
flagged version everywhere, so a derived 21K valuation can be labelled as the
estimate it is. That means widening `boardRateFor` or adding a sibling beside
it, not inventing a third rule.

**(c) `FALLBACK_SNAPSHOT` must never price a portfolio.** `src/lib/rates.ts`
carries hard-coded figures so the homepage band never renders empty, and every
calculator in the codebase already refuses to work from them —
`if (!snapshot?.date) return undefined` in `zakatFor`, `sellingRateFor`,
`buyingRateFor` and `priceEntry`. The portfolio must do the same, and say "the
board could not be read" rather than showing a value.

### 3.6 Two tola constants, and they differ

- `TOLA_IN_GRAMS = 11.6638` (`src/lib/rates.ts`) — the storefront's.
- `SHEET_TOLA_GRAMS = 11.664` (`src/lib/counter-calc.ts`) — the shop's own
  spreadsheet's, because staff check the admin calculator against that sheet and
  _"a figure that disagrees with the sheet by any amount is a figure nobody
  trusts"_.

`gramsToTola` in `src/lib/customers.ts` uses the **sheet** constant (11.664). The
spec names 11.6638. The portfolio is a customer-facing valuation, not a counter
document, so it should use `TOLA_IN_GRAMS` — but note that the ledger screen
sitting next to it converts with the other one. The difference is about Rs 3 on
a lakh. **Worth one line in the plan so the choice is made once rather than
drifting**; it is not worth changing either constant.

### 3.7 The international board is not a rate source

`src/lib/markets.ts` / `markets-board.ts` / `tradingview.ts` and
`mobile/app/src/components/MarketsBoard.tsx` read `market_snapshot` (a single-row
cache written by the `market-rates` edge function): XAU/USD, silver, BTC, crude,
USD/PKR, a Fed card and an economic calendar. It has
`perTolaPKR(usdPerOunce, usdPkr)` and `GRAMS_PER_TROY_OUNCE = 31.1034768`.

This is **context, not valuation.** It is an international spot price converted
at an FX rate; the shop's board is a Sarafa Market price and the two differ.
Pricing a customer's holdings off XAU/USD would put a number on the screen that
the shop will not honour at the counter. The spec is right to say "use the shop's
existing verified rate system", and `market_snapshot` should not appear anywhere
in this feature's arithmetic.

---

## 4. What else already exists and must be reused, not rewritten

| need                    | what is already there                                                                                                                                                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tola ↔ gram             | `TOLA_IN_GRAMS`, `metalValue(amount, unit, rate)` in `src/lib/rates.ts` — prices off the rate for the unit typed in, deliberately, so a tola input lands on the published per-tola figure                                                                       |
| purity → rate           | `sellingRateFor`, `buyingRateFor`, `normaliseGoldPurity` (`src/lib/rates.ts`)                                                                                                                                                                                   |
| derived-rate flag       | `boardRateFor` → `{ karat, perTola, derived }` (`src/lib/entry-pricing.ts`)                                                                                                                                                                                     |
| rate timestamp          | `formatRateStamp`, `formatRateTimestamp`, `rateStampParts` — pinned to `Asia/Karachi` with `hourCycle: "h12"` (an Android WebView bug once printed 12:27 pm as "0:27 pm")                                                                                       |
| stale-board warning     | `rateAgeDays`, `rateAgeNote` (`src/lib/rates.ts`)                                                                                                                                                                                                               |
| rate series for a chart | `fetchKaratSeries(karat, days)` (`src/lib/rates.ts`), `ratePriorTo` (`src/lib/reports.ts`)                                                                                                                                                                      |
| line-chart geometry     | `src/lib/rate-trend.ts` — `TREND_WINDOWS = [7, 30, 90, 0]`, `summariseTrend`, `trendGeometry`, `nearestDot`, plus `TREND_BOX` / `TREND_BOX_NARROW`. **The performance chart is already built**, and its windows are already honest about what the data supports |
| valuation of a weight   | `zakatFor` in `mobile/app/src/lib/zakat.ts` is the nearest existing thing: holdings in, value out, an `unpriced` count for purities with no rate, and `undefined` without a published board                                                                     |
| weight display          | `roundGrams`, `formatWeightGrams`, `formatWeightTola` (`mobile/app/src/lib/weight.ts`)                                                                                                                                                                          |
| rupee / gram formatting | `formatLedgerPKR`, `formatLedgerGrams`, `formatGramsAndTola` (`src/lib/customers.ts`)                                                                                                                                                                           |
| share card + PDF        | `renderStatementCard`, `renderStatementPdf` (`src/lib/share-card.ts`, `src/lib/pdf.ts`), `shareImage` / `shareText` (`mobile/app/src/lib/share.ts` — the WebView has **no** `navigator.share`)                                                                  |
| grouping and totals     | `groupBy`, `valueAt`, `buildStockReport` (`src/lib/reports.ts`)                                                                                                                                                                                                 |
| Karachi dates           | `src/lib/pkt.ts`, and `happened_on`'s own default expression                                                                                                                                                                                                    |

---

## 5. Navigation, design system, i18n

### 5.1 Where the screens go

- **App drawer**, beside "Mera hisaab": one row, `drawer.portfolio`. The bottom
  bar stays at five. The dashboard is the screen; add purchase, record sale,
  transactions and analytics open over it the way `PiecesScreen` opens a piece —
  pushed history entries, so Android's back button walks out the way the
  customer came in.
- **Website**: optional, and probably later. `/account` already exists and shares
  `src/lib/customers.ts` with the app. If the owner wants the portfolio on the
  website too, it is a second set of screens over the same `src/lib` module and
  no new arithmetic. It is not needed for the first build.

### 5.2 Design system

- `mobile/app/src/index.css` declares `--radius-action: 9999px` in `@theme`.
  **Everything in the app is a pill**; shape comes from `--radius-action` /
  `--radius-field`, never a hand-written class.
- `mobile/app/src/components/AppButton.tsx` has three variants, split by what the
  button does: `primary` (the green one, one per screen), `gold` (the brand's
  invitation), `quiet`. Full width by default.
- `card-lift` / `card-lift-sm` are the house card. `glass-rail` and `tab-pill`
  are the nav. `screen-in` is the 190 ms arrival animation, keyed on the view in
  `App.tsx`.
- Dark mode is real and tested; `.dark .card-lift` re-tunes the shadows because
  the brand's green at 5% is invisible on a green page.
- Rupee figures in the app go inside `MoneyProvider`
  (`mobile/app/src/components/Money.tsx`) — **except** the ledger, which
  `App.tsx` deliberately excludes from the second-currency `Approx` treatment:
  _"a debt said again in pounds is a second figure next to the only one that can
  be settled at the counter."_ **A portfolio valuation is in the same category
  and should make the same choice.**
- The owner's standing preference: figures, not "why" paragraphs, on app
  screens. One-line input hints and warnings are fine. This matters here because
  a portfolio screen invites exactly the kind of explanatory prose he has already
  asked not to see.

### 5.3 i18n

`src/lib/i18n.ts` — hand-rolled, two languages, `defineStrings` / `makeUseT`,
every id holding its English and its Urdu side by side so one cannot be added
without the other. Dictionaries: `src/lib/strings/shared.ts` (both halves),
`src/lib/strings/site.ts` (website), `src/lib/strings/ledger.ts` (ledger words),
`mobile/app/src/lib/strings.ts` (app screens, ~670 lines).

Urdu is RTL via `applyLang`; `ltr()` isolates Latin runs so "4:28 PM" does not
reorder inside an Urdu sentence. Admin stays English whatever the visitor chose.
SSR renders English.

**New portfolio strings go in `mobile/app/src/lib/strings.ts`**, with anything
shared in `src/lib/strings/`. Urdu is required at the same time, not afterwards:
`defineStrings` will not accept a key with one language.

---

## 6. Security

### 6.1 The patterns this schema already uses

1. **`SECURITY DEFINER` with a pinned `search_path`** for the identity
   functions: `is_admin()`, `current_customer_id()`. Both return `NULL`/false for
   everyone who does not qualify, and `column = NULL` is `NULL`, which is not
   true — so every policy built on them **fails closed**.
2. **`REVOKE ALL FROM anon, authenticated` and then a narrow `GRANT`.** Supabase
   ships `ALTER DEFAULT PRIVILEGES` granting ALL on new objects to `anon`,
   `authenticated` and `service_role`; the silver migration records finding
   `authenticated` holding all seven privileges on a freshly created view. **Any
   new table or view must revoke before it grants.**
3. **`security_invoker = true` on every view**, restated every time the view is
   written, because `CREATE OR REPLACE VIEW` does not inherit it. The ledger
   migrations say this three times because it was got wrong twice.
4. **Append-only audit written by a trigger and nothing else**:
   `gold_rate_history` grants no INSERT/UPDATE/DELETE to any API role, so its
   append-only property does not rest on the absence of a policy.
5. **No service-role key in the frontend, ever.** The only service-role code is
   in edge functions, and `customer-accounts` builds its service-role client
   _only after_ asking the database `is_admin()` through a client carrying the
   caller's own token.
6. **Generated columns for anything a client could lie about** —
   `signed_amount_pkr`, `signed_weight_g`, `signed_silver_g`.

### 6.2 The questions this feature raises

- **A customer writes their own rows.** That is new. Nothing in this schema
  currently gives `authenticated` an INSERT policy on a table of its own rows;
  the nearest are `place_order` and `register_push_device`, which are
  `SECURITY DEFINER` RPCs over tables that grant nothing at all. The `WITH CHECK`
  must pin `portfolio_id` to the caller's own portfolio on insert **and** on
  update, or a customer can move a row into someone else's book.
- **"Cannot sell more than you hold" is a cross-row invariant**, and a CHECK
  constraint cannot express it. Two taps on "record sale" are a real race: this
  is a WebView on a phone on one bar of signal, and a double-tap is the normal
  failure, not the exotic one. It has to be serialised server-side.
- **Editing or deleting a transaction changes a balance derived from it.** The
  ledger avoided this entirely by never letting a customer write. Here the spec
  asks for edit-with-recalculation and delete-behind-confirmation, so the audit
  trail is not optional — and by the `gold_rate_history` precedent it must be
  written by a trigger no API role can write to directly.
- **Rate lookup is a public read.** `gold_rates` is readable by `anon`, so
  nothing about valuation leaks anything. Good.
- **The app's Supabase client carries the publishable key.** Anyone can post at
  the API directly, which is why `customers` restates the phone rule as a CHECK
  even though `src/lib/phone.ts` already validates it. Every portfolio constraint
  must likewise exist in the database and not only in the form.

### 6.3 The admin question, stated plainly

Every policy in this schema reads `USING (own row OR public.is_admin())`. If the
portfolio tables follow it, both rows of `admin_users` can read every customer's
holdings — their gold, what they paid for it, and whom they bought it from. The
spec says admin sees **aggregate usage only**.

So the portfolio's SELECT policy should be keyed on the caller's own sign-in
(`portfolio_id = current_portfolio_id()`, which reads `auth.uid()` as built in
#268) **with no `is_admin()` branch**,
and the admin's aggregate screen should read a `SECURITY DEFINER` function that
returns counts and sums and **no identifier of any kind** — the one place in this schema
where definer rights are the privacy-preserving choice rather than the risky one.

This is a deliberate break from the house pattern and the owner should agree to
it explicitly, because it also means **the shop cannot help a customer who has
muddled their own portfolio.** That is the trade: privacy, or support. It cannot
be both.

**There is a limit to that claim, and it should be written down.** The policies
keep staff out of the panel and out of the API. They do not stop anyone who can
reset a sign-in's PIN. A password reset through Auth opens the account, and once
inside, every policy allows access, because the person asking _is_ the account
owner. The ledger has the same gap, and no policy could close it. Opening the
portfolio to everybody makes the gap matter more: self-made accounts have no
counter visit behind them, and when someone forgets their PIN, the shop will be
the one asked to reset it. What is true is that the shop cannot read a portfolio
in the ordinary course of its work, not that it never could.

---

## 7. What the admin panel already does

`/admin`, nine screens plus the index, real RLS auth (`admin_users`,
`is_admin()`, `useAdminSession`), used daily. Nav from `src/routes/admin.tsx`:
Enquiries, Orders, Custom, Visits, **Customers**, Products, Reviews, Categories,
**Gold rate**, **Calculator**, **Reports**.

Relevant to this feature:

- **Customers** (`src/routes/admin/customers.tsx`, ~1,100 lines) — creates
  accounts, sets PINs, files ledger entries with the pricing form from
  `src/lib/entry-pricing.ts`, archives. This is where a portfolio **aggregate**
  tile belongs, or a tenth screen if the owner wants more than a tile.
- **Gold rate** (`src/routes/admin/rates.tsx`) — publishes the board, with
  `deriveFrom24k` and a "Currently live" share.
- **Reports** (`src/routes/admin/reports.tsx` + `src/lib/reports.ts`) — stock
  valuation, grouping, rate change over a window. This is the pattern for an
  aggregate screen: pure arithmetic in `src/lib/`, the screen a layout of its
  results.

**Nothing here needs a second admin panel**, and the spec is right that
individual portfolios are not for shop staff.

---

## 8. Notifications — the spec asks for something the current system cannot do

`push_devices` holds **a token and nothing else**: no name, no number, nothing
that says who is holding the phone. The migration is explicit that this is the
point. `rate_alerts` (`off` / `daily` / `every`) and `new_pieces` are per-device
preferences. The table is closed to `anon` and `authenticated` alike; a phone
reaches it only through `register_push_device`, `forget_push_device` and
`set_push_preferences`, all `SECURITY DEFINER`. Delivery is FCM via the
`notify-enquiry` edge function, triggered from `gold_rates` writes.
`rate_alerts_sent` (45 rows) and `piece_alerts_sent` (5 rows) dedupe.

Of the four notifications the spec asks for:

| asked for                        | can it be built on what exists                                                                                                                                                                                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| rate target hit                  | **partly.** Rate alerts exist, but they fire on _any_ publish, not on a threshold. A per-device target is a new column and a new comparison inside the existing trigger — a small, honest addition that needs no identity at all.                                       |
| portfolio moved past a threshold | **no.** It requires knowing whose portfolio a device belongs to.                                                                                                                                                                                                        |
| weekly summary                   | **no.** Same reason, and there is no scheduler: `pg_cron` is not installed (the project has `pg_net`, `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault`, `uuid-ossp` and nothing else), and every notification here is trigger-driven off a database write. |
| each switchable                  | yes — `set_push_preferences` already has that shape.                                                                                                                                                                                                                    |

The two personal ones require linking a device to a customer, which **destroys
the anonymity that table was built for**: a token would then identify a named
person with a known debt. If the owner wants them, the right shape is a
_separate_ opt-in table linking a token to a customer, written only by a definer
RPC that requires the customer's own session — so the anonymous table stays
anonymous and the link is something the customer chose, once, knowingly.

**Recommendation: the first build ships a rate-target alert and nothing
personal.** The weekly summary needs a scheduler this project does not have and
should be a later decision.

---

## 9. Database changes this feature needs

Sketched here; specified in the technical plan. Roughly the spec's three tables,
adjusted to what is already present. The migration in #268 now exists and is the
authoritative version: where this sketch differs from it, follow the migration.

- **`gold_portfolios`** — one per sign-in.
  `auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE`.
  This was `customer_id` until the owner opened the feature to everybody
  (§2.3).
  It earns its place for two reasons: it is the row to lock in order to serialise
  writes (§6.2), and it is where per-portfolio settings live (alert thresholds,
  preferred weight unit). **It holds no balances.**
- **`gold_portfolio_transactions`** — not `gold_transactions`; the name must not
  read as the shop's own transactions. `kind` in (`purchase`, `sale`,
  `adjustment`), `happened_on date` (Karachi default, floor at `1990-01-01` since
  historical purchases are the whole point), `weight_g numeric(10,3)`,
  `purity text`, `rate_per_tola_pkr numeric(12,2)`,
  `amount_paid_pkr numeric(12,2)` — **the customer's own figure, never forced to
  equal the computed gold value** — `making_charges_pkr`, `other_charges_pkr`,
  `counterparty text`, `notes text`, plus generated columns for the derived
  weights so no client can disagree about them.
- **`gold_portfolio_audit`** — the `gold_rate_history` shape: append-only,
  trigger-written, no write grant to any API role, readable by the owning
  customer and not by admins.
- **`portfolio_snapshots`** — **probably not, and not in the first build.** A
  snapshot is _holdings as of date D × the published rate for D_, and both sides
  of that are already in the database. A snapshot table would be a cache that can
  drift from its own inputs, which is the exact failure `customer_transactions`
  has no balance column in order to avoid. Build the series as a SQL function
  over transactions and `gold_rates`; add a materialised cache only if a real
  phone on a real connection turns out to be slow. **This is the honest answer
  to "never fabricate history": there is no history to fabricate, because it can
  be derived.**
- Indexes: `(portfolio_id, happened_on DESC, created_at DESC)` — the ledger's own
  index shape, because it is the same query.
- No `float` anywhere. `numeric` for money and weight; `integer` for rates where
  they mirror `gold_rates`.

---

## 10. Files that would change

**New, website side (the shared logic):**

- `src/lib/portfolio.ts` — types, conversions, cost basis, P/L. The only place
  the arithmetic lives.
- `src/lib/portfolio.test.ts`
- `src/lib/portfolio-valuation.ts` (or folded into the above) — holdings ×
  `sellingRateFor`, with the derived flag carried through. (Folded in: #268.)
- `src/lib/portfolio-account.ts` and its test — the sign-up and sign-in for a
  person without a ledger account, in its own address space (#269).
- `supabase/functions/portfolio-signup/` — the Edge Function that opens those
  accounts, with its rules and their tests (#269).

**New, app side (screens only):**

- `mobile/app/src/screens/PortfolioScreen.tsx` (dashboard)
- `mobile/app/src/screens/PortfolioEntryScreen.tsx` (add purchase / record sale)
- `mobile/app/src/screens/PortfolioTransactionsScreen.tsx`
- `mobile/app/src/screens/PortfolioAnalyticsScreen.tsx`

**Touched:**

- `mobile/app/src/lib/views.ts` — the new view names
- `mobile/app/src/App.tsx` — the render lines
- `mobile/app/src/components/SideDrawer.tsx` — one drawer row
- `mobile/app/src/lib/strings.ts` — English and Urdu for every new string
- `src/lib/rates.ts` or `src/lib/entry-pricing.ts` — a purity→rate helper that
  carries `derived`. (The 20K read in §3.5(a) is already done, in its own PR.)
- `src/routes/admin/customers.tsx` — the aggregate tile

**New, database:**

- two migrations under `supabase/migrations/`. The portfolio tables (#268)
  were **applied to the live database on 17 December**, at the owner's
  go-ahead. So was the sign-up gate, `portfolio_signup_gate()` (#269), the same
  day, with the `portfolio-signup` function deployed beside it. The rollout
  order still matters, because Vercel deploys `master`
  immediately (see `docs/migration-rollout-checklist.md`).

**Not touched:** the Android package ID, the signing config, the Play listing,
the five bottom tabs, `customer_transactions` and its policies, `gold_rates` and
its trigger, and the admin panel's existing nine screens.

---

## 11. Where the spec asks for something this codebase makes hard

Said plainly, because a plan that quietly promises everything is worth less than
one that names the real problems.

1. **"Equivalent 24K weight … valued at the 24K rate" overstates every holding
   by 1.46%** against the shop's own board, because the shop's purity ladder
   hangs off Pathor and not off 24K (§3.4). Use `sellingRateFor`; keep
   equivalent-24K as a display figure.

2. **"Current market value" is ambiguous and the two answers are 18% apart.**
   Board rate (what the shop sells at) vs 20K buy-back (what the customer would
   actually receive). Neither is wrong; only one of them is what the customer
   means. Decision needed.

3. **21K and 18K have had no rate since 28 August 2026.** They can be derived
   from Pathor and labelled as estimates — the machinery exists — but a dashboard
   whose headline figure rests on a derived rate is a dashboard whose headline is
   an estimate. Offer the three board purities first, and Pathor, which the spec
   forgot.

4. **1y and all-time analytics do not exist yet.** Four months of rates. Offer
   7d / 30d / 3m / "since the board began", and grow the list as the table grows
   — `src/lib/rate-trend.ts` already works that way.

5. **A purchase older than August 2026 can never be charted.** Its cost basis is
   real; its historical valuation is not available at any price.

6. **Two of the four notifications cannot be built without compromising
   `push_devices`' deliberate anonymity**, and the weekly one additionally needs
   a scheduler that is not installed (§8).

7. **"Admin sees aggregates only" breaks the house RLS pattern** and costs the
   shop the ability to help a customer who has muddled their own numbers (§6.3).

8. **Realized P/L will look bad on the first sale, and that will be correct.**
   Making charges and stones are cost and not recoverable gold value, so a
   customer who bought a bridal set at 18% making and sells it back the next week
   is down that 18% plus the kaat. The screen has to say why without becoming the
   explanatory essay the owner has already asked not to see — one line, not a
   paragraph.

9. **"Never call an unrealized gain a guaranteed profit" is a copy problem as
   much as a code one, and this app is bilingual.** The Urdu has to be as careful
   as the English, and the Urdu in this project is the counter's Urdu, not
   translated English. That is a real cost and it belongs in the estimate.

10. **The portfolio's gold total and the ledger's gold total will sit two screens
    apart and mean different things** (§2.3). This is the single most likely way
    for the feature to confuse the shop's own customers, and it is a wording
    problem that no amount of correct arithmetic fixes.

---

## 12. Staged implementation plan

Each stage is a PR the owner merges, and each leaves `master` in a working
state. Nothing below starts until both this document and the technical plan are
approved.

**Stage 0 — decisions.** The four questions in §0. Nothing is built first.
_Done: answered 17 December._

**Stage 1 — the migration.** Tables,
constraints, generated columns, RLS, the guard trigger, the audit trigger, the
aggregate function. Reviewed against the two-account RLS test plan in the
technical plan. The owner applies it, following
`docs/migration-rollout-checklist.md`. _Written in #268. Applied to the live
database on 17 December and checked there with a two-user test, which was
rolled back afterwards._

**Stage 2 — `src/lib/portfolio.ts` and its tests, with no UI at all.**
Conversions both ways, purity-adjusted valuation, acquisition cost,
weighted-average basis, partial sales, realized and unrealized P/L, several
purchases, several purities, invalid input, missing rate. This is the stage that
can be got wrong silently, so it ships alone and fully tested before a screen
exists. _Done in #268, 17 tests._

**Stage 3 — the dashboard, read-only.** Holdings, cost, value, unrealized P/L,
the 24K rate with its timestamp, the chart from `src/lib/rate-trend.ts`. No
writes. Verifiable against test rows filed by hand. **This stage also needs the
sign-up screen**, because a person without a ledger account cannot reach the
dashboard any other way. Its library, and the Edge Function that opens the
account, are in #269. Before that screen reaches Play, the app also needs a way
to delete the account it lets people make. Play requires one, in the app and as
a web link.

**Stage 4 — add purchase and record sale.** The forms and the two-tap race test.
The refusal to sell more than the customer holds already exists, as a trigger in
#268, so it works whichever form or request the write comes through.

**Stage 5 — transactions list, edit, delete, audit trail, PDF export.**

**Stage 6 — analytics.** Only the windows the data supports.

**Stage 7 — the admin aggregate tile, and the rate-target notification.** The two
personal notifications are a separate decision, not a stage.

**Stage 8 — Urdu pass, dark-mode pass, and an Android release.** The owner builds
and uploads every release himself; nothing above reaches a phone until he does.
