-- ---------------------------------------------------------------------------
-- My Gold Portfolio: a person's own book, beside the shop's
-- ---------------------------------------------------------------------------
--
-- Anybody with an account records the gold they own -- bought here or
-- anywhere -- and the app tells them what it is worth at today's board, what
-- it cost, and the difference. Designed in MY_GOLD_PORTFOLIO_AUDIT.md and
-- MY_GOLD_PORTFOLIO_TECHNICAL_PLAN.md, both reviewed before this was written.
--
-- NOT APPLIED BY THIS BRANCH. `db push` and `apply_migration` are refused in
-- this project, so the owner applies it. Nothing that ships before it reads
-- these tables and there is no UI in this branch at all, so applying it early
-- is safe and applying it late is safe.
--
-- THIS IS THE SECOND BOOK AND NOT THE SAME BOOK. customer_transactions is the
-- SHOP's record of a customer: what they owe, and what metal the shop is
-- physically holding for them. Only the shop writes it -- that table has no
-- customer INSERT policy of any kind, because a customer who could add a
-- payment could write off their own debt. This is the opposite: only the
-- customer writes it, and the shop cannot read it at all (see ACCESS).
--
-- The two must never be added together. A customer with 10 g left at the
-- counter and 50 g at home holds 50 g by this table and is owed 10 g by that
-- one, and a screen that prints 60 g has told them something false. The
-- screens say "what you own" here and "at the shop" there, and nothing in
-- either table references the other.
--
-- WHO A PORTFOLIO BELONGS TO. A SIGN-IN, by auth.users.id, and not a page of
-- the shop's book. The owner settled this on 17 December: the portfolio is for
-- everybody, not only the people written in the ledger. So this table keys on
-- auth.uid() directly and never asks whether the person asking is a customer.
-- An earlier draft of this migration had customer_id REFERENCES customers,
-- which would have made a ledger row a precondition for tracking your own
-- gold. It is not one.
--
-- WHAT THAT DOES NOT FIX, and is therefore still to decide: nobody can sign
-- THEMSELVES up. An account exists only when the shop makes one at the counter
-- -- the customer-accounts function creates the auth user and sets
-- customers.auth_user_id -- and there is no signUp() call anywhere in either
-- client. So "for everybody" is true of this schema and not yet true of the
-- product. The route in is a separate decision and a security-shaped one: a
-- self-registration that minted <phone>@customers.<the shop's domain> accounts
-- would let a stranger take the address the shop later hands to that number's
-- real owner, which is the one failure the ledger was built to prevent. A
-- portfolio sign-up therefore belongs in its own namespace, or starts
-- anonymous and is claimed later. Nothing below depends on which.
--
-- Two consequences of keying on the sign-in, both wanted. An administrator who
-- uses the feature gets a portfolio like anybody else. And a customer whose
-- LEDGER is archived keeps theirs: their own gold is not the shop's to close.
--
-- WHAT IS DERIVED AND WHAT IS STORED. Holdings, cost basis and every total are
-- SUMs over gold_portfolio_transactions. There is no balance column anywhere
-- here, for the reason the ledger gives at length: a stored total is a second
-- source of truth about money, and the day it disagrees with the entries that
-- made it nobody can tell which one is wrong. gold_portfolios stores no
-- figures at all -- it exists to be LOCKED (see the holdings trigger) and to
-- hold one display preference.
--
-- Additive. No existing table is altered, no existing row is read or written,
-- and nothing here is referenced by anything that already runs.

BEGIN;

-- ---------------------------------------------------------------------------
-- The portfolio
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.gold_portfolios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  /*
   * One per sign-in. UNIQUE rather than the primary key, so that a second
   * portfolio for one person would be a schema change rather than an accident.
   *
   * CASCADE, where customers.auth_user_id is SET NULL, and that difference is
   * the whole distinction between the two books. Deleting an auth user must
   * never take a LEDGER with it: that is the shop's record of what crossed its
   * own counter and it has to outlive any sign-in. This table is the opposite.
   * The sign-in is the only thing that identifies it, nothing else points at
   * it, and a row whose auth user is gone is a row no query can ever reach
   * again -- keeping it would be keeping unreadable data forever.
   *
   * The cost, said plainly because CASCADE cannot be undone: deleting an auth
   * user destroys that person's whole investment history, audit rows included.
   * The shop does that approximately never. `delete` in the customer-accounts
   * function is for an account that should not have existed -- a duplicate or
   * a mistyped number -- and no screen anywhere deletes an auth user who has
   * used this feature.
   */
  auth_user_id uuid NOT NULL UNIQUE
    REFERENCES auth.users (id) ON DELETE CASCADE,

  /* Grams or tola, whichever the customer last typed in. A display preference
   * and nothing more: every weight in this schema is stored in grams. */
  preferred_unit text NOT NULL DEFAULT 'tola',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gold_portfolios_limits') THEN
    ALTER TABLE public.gold_portfolios ADD CONSTRAINT gold_portfolios_limits CHECK (
      preferred_unit IN ('g', 'tola')
    );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- What the customer did
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.gold_portfolio_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  portfolio_id uuid NOT NULL
    REFERENCES public.gold_portfolios (id) ON DELETE CASCADE,

  /*
   * Two directions, and only two.
   *
   *   purchase   gold acquired, from anywhere
   *   sale       gold disposed of, to anyone
   *
   * A correction -- a re-weighing, gold given away, gold inherited -- is filed
   * as whichever of those two it actually is, with is_adjustment set. There is
   * deliberately no third signed kind: an entry whose direction depends on the
   * sign of its amount is an entry somebody files backwards one busy
   * afternoon, which is the reasoning customer_transactions already settled.
   */
  kind text NOT NULL,

  /*
   * The day the customer says it happened, in Pakistan. A date and not a
   * timestamp, like the ledger: people remember days, not minutes.
   *
   * The default is read in Asia/Karachi because a server thinking in UTC is
   * five hours behind the shop, and after 7pm that is the wrong day.
   */
  happened_on date NOT NULL
    DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date,

  /* Grams, to a milligram, as the scale reads. Tola is a presentation of this,
   * worked out once in TypeScript from one constant. Storing tola would mean
   * storing a rounded figure and recomputing grams from it, which loses the
   * weighing. */
  weight_g numeric(10, 3) NOT NULL,

  /* "24K", "23.65K", "22K" -- written as the board writes them, because the
   * customer reads this next to a rate they have already seen. Free text with
   * a CHECK on its shape rather than an enum: a hallmark can read 19.5K, and
   * the board's own list of purities has changed twice already. */
  purity text NOT NULL,

  /* The rate the customer transacted at, per tola. Typed by hand for anything
   * historical -- gold_rates only reaches back to 2026-08-17, and a purchase
   * made at somebody's wedding in 1994 has no row in it. */
  rate_per_tola_pkr numeric(12, 2) NOT NULL,

  /*
   * What actually changed hands. THE CUSTOMER'S OWN FIGURE.
   *
   * Never forced to equal weight x rate, and deliberately not a generated
   * column. A bill is negotiated: a regular customer is given a rupee or two
   * off the tola, old gold is argued over, and a round figure gets paid. The
   * form shows the computed gold value beside this box so the difference is
   * visible, and the difference is information rather than an error.
   */
  amount_paid_pkr numeric(12, 2) NOT NULL,

  /*
   * Cost, and never recoverable gold value.
   *
   * This is the pair of columns that makes the arithmetic honest and the first
   * sale look bad. Making charges and stones are gone the moment the piece is
   * made; a customer who paid 18% making and sells the gold back next week is
   * down that 18% plus the kaat, and the realised figure says so.
   */
  making_charges_pkr numeric(12, 2) NOT NULL DEFAULT 0,
  other_charges_pkr numeric(12, 2) NOT NULL DEFAULT 0,

  /* Who it was with. The shop's own name is just one possible value here --
   * most of what a customer holds was not bought at this counter. */
  counterparty text,
  notes text,

  /* A correction rather than a transaction. Counted in holdings and in cost
   * basis; kept out of "total bought" and "total sold", which are about
   * trading and would otherwise be inflated by every re-weighing. */
  is_adjustment boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- The figures the database works out, so no client can disagree about them
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'gold_portfolio_transactions'
      AND column_name = 'karat'
  ) THEN
    ALTER TABLE public.gold_portfolio_transactions
      /*
       * The karat as a number, parsed once, here.
       *
       * Every holdings query groups on it and the pure-gold figure is worked
       * from it, so parsing a text purity in TypeScript on every read, in two
       * bundles, is how normaliseGoldPurity and karatOf came to exist twice
       * already. The CHECK below refuses any purity this cannot read, so a
       * stored row never carries NULL here.
       */
      ADD COLUMN karat numeric(4, 2) GENERATED ALWAYS AS (
        (regexp_match(purity, '^([0-9]+(\.[0-9]+)?)K$'))[1]::numeric
      ) STORED,

      /*
       * Signed grams: the one definition of what a kind does to a holding.
       *
       * The same arrangement as signed_amount_pkr on the ledger, and for the
       * same reason -- every total, in SQL and in TypeScript, is a sum of this
       * column, so the app, the website and the holdings trigger below cannot
       * hold different opinions about which way an entry points.
       */
      ADD COLUMN signed_weight_g numeric(11, 3) GENERATED ALWAYS AS (
        CASE WHEN kind = 'purchase' THEN weight_g ELSE -weight_g END
      ) STORED,

      /*
       * What the gold cost to acquire, all in.
       *
       * On a sale this is the gross proceeds plus any cost of selling, which
       * is why other_charges is added on both sides: a commission paid to sell
       * reduces what the customer netted, and the realised figure subtracts
       * this from the proceeds rather than adding it to them. See
       * src/lib/portfolio.ts, which is the only thing that reads it.
       */
      ADD COLUMN total_cost_pkr numeric(14, 2) GENERATED ALWAYS AS (
        amount_paid_pkr + making_charges_pkr + other_charges_pkr
      ) STORED;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- What an entry is allowed to be
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'gold_portfolio_transactions_limits'
  ) THEN
    ALTER TABLE public.gold_portfolio_transactions
      ADD CONSTRAINT gold_portfolio_transactions_limits CHECK (
        kind IN ('purchase', 'sale')

        /* A weighing, not a blank line. Ten kilograms is about 857 tola, far
         * past anything a private holder has: a guard against a slipped
         * decimal point, the same job the ledger's cap does. */
        AND weight_g > 0
        AND weight_g <= 10000

        /*
         * A gold purity and nothing else.
         *
         * Said again on this side of the wire because the publishable key
         * means anybody can post at the API directly -- the same reasoning
         * that put the phone rule in a CHECK as well as in src/lib/phone.ts.
         * Silver's 999 and a 25K that cannot exist are both refused here
         * rather than priced, which is normaliseGoldPurity's rule in SQL.
         */
        AND purity ~ '^[0-9]+(\.[0-9]+)?K$'
        AND (regexp_match(purity, '^([0-9]+(\.[0-9]+)?)K$'))[1]::numeric > 0
        AND (regexp_match(purity, '^([0-9]+(\.[0-9]+)?)K$'))[1]::numeric <= 24

        /* A rate somebody paid. Ten lakh a tola is about 2.5x today's board,
         * so this will need raising one day, which is the right kind of
         * problem to have. */
        AND rate_per_tola_pkr > 0
        AND rate_per_tola_pkr <= 1000000

        AND amount_paid_pkr >= 0
        AND amount_paid_pkr <= 100000000
        AND making_charges_pkr >= 0
        AND making_charges_pkr <= 100000000
        AND other_charges_pkr >= 0
        AND other_charges_pkr <= 100000000

        /*
         * Nineteen ninety.
         *
         * The ledger floors at 2020 because that is when the shop's book
         * begins. This floors far earlier on purpose: a historical purchase is
         * the whole point of the feature, and somebody who bought at their own
         * wedding in 1994 has to be able to say so. There is no upper bound
         * here -- "not after today" is not an immutable expression and so
         * cannot be a CHECK; the guard trigger does it.
         */
        AND happened_on >= DATE '1990-01-01'

        AND (counterparty IS NULL OR length(btrim(counterparty)) BETWEEN 1 AND 80)
        AND (notes IS NULL OR length(btrim(notes)) <= 300)
      );
  END IF;
END $$;

/* The customer's own book: their entries, newest first. The shape the ledger
 * uses, because it is the same query. */
CREATE INDEX IF NOT EXISTS gold_portfolio_transactions_book_idx
  ON public.gold_portfolio_transactions (portfolio_id, happened_on DESC, created_at DESC);

/* Holdings and cost basis are pooled per purity, so this is what every total
 * on the dashboard reads, and what the holdings trigger re-derives. */
CREATE INDEX IF NOT EXISTS gold_portfolio_transactions_holdings_idx
  ON public.gold_portfolio_transactions (portfolio_id, purity, happened_on);

-- ---------------------------------------------------------------------------
-- The audit
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.gold_portfolio_audit (
  /* An identity column rather than a uuid, like gold_rate_history: this is a
   * log, and reading it back in the order it was written is most of what
   * anybody wants from it. GENERATED ALWAYS so an id cannot be supplied. */
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  portfolio_id uuid NOT NULL
    REFERENCES public.gold_portfolios (id) ON DELETE CASCADE,

  /* Which entry, not which row: the transaction may since have been deleted,
   * so this deliberately carries no foreign key to it. The portfolio key
   * stays, because a deleted portfolio has nobody left to show this to. */
  transaction_id uuid NOT NULL,

  action text NOT NULL,

  /*
   * The whole row, before and after. Null on the side that does not exist.
   *
   * jsonb rather than a column per field, which is the opposite of what
   * gold_rate_history does and is deliberate: that table logs four figures on
   * a table that has not changed shape in a year, while this one would need a
   * migration every time the transaction table gained a column. Nothing
   * queries inside it -- it is read as a list of changes, newest first.
   */
  old_row jsonb,
  new_row jsonb,

  /* Null when the change did not come from a signed-in request. For this table
   * that should never happen, and is worth seeing if it does. */
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gold_portfolio_audit_limits') THEN
    ALTER TABLE public.gold_portfolio_audit ADD CONSTRAINT gold_portfolio_audit_limits CHECK (
      action IN ('insert', 'update', 'delete')
    );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS gold_portfolio_audit_book_idx
  ON public.gold_portfolio_audit (portfolio_id, changed_at DESC);

-- ---------------------------------------------------------------------------
-- Whose portfolio belongs to whoever is asking
-- ---------------------------------------------------------------------------

/*
 * The signed-in person's portfolio id, or NULL.
 *
 * The same shape as the ledger's current_customer_id(): SECURITY DEFINER with
 * a pinned search_path, so a policy on the transactions table can ask the
 * question without re-entering gold_portfolios' own RLS from inside a policy
 * on another table. It does NOT go through current_customer_id(), which would
 * put a ledger row back in the way.
 *
 * NULL for anyone with no session, and for anyone who has never opened a
 * portfolio. A policy comparing a column to NULL yields NULL, which is not
 * true, so both cases fail closed.
 */
CREATE OR REPLACE FUNCTION public.current_portfolio_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id
  FROM public.gold_portfolios p
  WHERE p.auth_user_id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.current_portfolio_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_portfolio_id() TO authenticated, service_role;

/*
 * Opening a portfolio, which a person does by using the feature.
 *
 * Definer rights, and it takes no arguments at all. That is the whole point: a
 * function that accepted a user id would be a function somebody eventually
 * calls with somebody else's. The row is created for whoever is asking, or the
 * one they already have is returned.
 */
CREATE OR REPLACE FUNCTION public.portfolio_ensure()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_portfolio uuid;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'portfolio.no_session';
  END IF;

  INSERT INTO public.gold_portfolios (auth_user_id)
  VALUES (v_user)
  ON CONFLICT (auth_user_id) DO NOTHING;

  SELECT p.id INTO v_portfolio
  FROM public.gold_portfolios p
  WHERE p.auth_user_id = v_user;

  RETURN v_portfolio;
END;
$$;

REVOKE ALL ON FUNCTION public.portfolio_ensure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portfolio_ensure() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The guard: what a row may say
-- ---------------------------------------------------------------------------

/*
 * Deliberately NOT a SECURITY DEFINER function.
 *
 * current_user inside a definer function is the function's owner, which would
 * make a current_user test meaningless. As an ordinary trigger function it is
 * the role PostgREST switched to -- `authenticated` for anyone signed in,
 * `service_role` for a server, `postgres` for a migration. The ledger's
 * customers_guard_link makes the same choice for the same reason.
 */
CREATE OR REPLACE FUNCTION public.gold_portfolio_transactions_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  /*
   * An entry may not be moved between portfolios.
   *
   * This is the one column where a mistake hands one customer another's
   * purchase. The policies refuse it too, through WITH CHECK -- two locks on
   * the same door, because this is the door.
   */
  IF TG_OP = 'UPDATE' AND NEW.portfolio_id IS DISTINCT FROM OLD.portfolio_id THEN
    RAISE EXCEPTION 'portfolio.locked_portfolio';
  END IF;

  /*
   * Nothing in the future.
   *
   * Not a CHECK, because "not after today" is not immutable. Read in the
   * shop's own calendar, so a customer filing an entry at 9pm in Mandi
   * Bahauddin is not told that today is tomorrow.
   */
  IF NEW.happened_on > (now() AT TIME ZONE 'Asia/Karachi')::date THEN
    RAISE EXCEPTION 'portfolio.future_date';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.gold_portfolio_transactions_guard()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS gold_portfolio_transactions_guard
  ON public.gold_portfolio_transactions;

CREATE TRIGGER gold_portfolio_transactions_guard
  BEFORE INSERT OR UPDATE ON public.gold_portfolio_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.gold_portfolio_transactions_guard();

-- ---------------------------------------------------------------------------
-- The holdings invariant, and the race it exists to lose
-- ---------------------------------------------------------------------------

/*
 * Nobody sells gold they do not hold.
 *
 * WHY THIS IS A TRIGGER AND NOT AN RPC. The plan put this check inside a
 * portfolio_record_sale function. A trigger is strictly better: the invariant
 * then holds however the write arrives -- through an RPC, through a plain
 * PostgREST insert under the policies below, or through a screen nobody has
 * written yet. An invariant that lives in one of several doors is an
 * invariant until somebody builds another door. The same reasoning that makes
 * signed_weight_g a generated column rather than a figure a client sends.
 *
 * WHY IT TAKES A LOCK. A CHECK constraint cannot see other rows, and READ
 * COMMITTED does not stop two concurrent sales from each passing a check
 * against the same starting holding: neither sees the other's uncommitted
 * insert. This is not exotic -- it is a WebView on a phone on one bar of
 * signal, and a double-tap is the normal failure. So every write to a
 * portfolio serialises on the gold_portfolios row first, which is the entire
 * reason that table exists. A second tap blocks until the first commits, then
 * re-derives and is refused.
 *
 * WHY IT IS AFTER, WHICH IS WHAT MAKES IT SHORT. An AFTER trigger sees the
 * table as it now stands, so the check is a plain SUM over the purity and
 * needs no arithmetic on NEW at all. A BEFORE version has to add NEW's own
 * delta on INSERT, exclude OLD on UPDATE -- except that an updated row keeps
 * its id, so "exclude OLD" would wrongly drop the new row too -- and cannot
 * see a DELETE at all. All of that disappears here. If it raises, the whole
 * statement rolls back, which is the only outcome that matters.
 *
 * WHY IT IS DEFINER. It has to sum rows the caller may not be able to see --
 * and more importantly, it must not be fooled by RLS into reading a smaller
 * holding than the portfolio really has.
 *
 * Note the purity set. An UPDATE may move an entry from one purity to another,
 * which can leave the purity it left oversold, and deleting a purchase can do
 * the same. So the check runs over every purity the statement touched.
 */
CREATE OR REPLACE FUNCTION public.gold_portfolio_transactions_holdings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_portfolio uuid;
  v_purities text[];
  v_purity text;
  v_grams numeric;
BEGIN
  /* NEW and OLD are read only where the operation actually has one. */
  IF TG_OP = 'DELETE' THEN
    v_portfolio := OLD.portfolio_id;
    v_purities := ARRAY[OLD.purity];
  ELSIF TG_OP = 'UPDATE' THEN
    v_portfolio := NEW.portfolio_id;
    v_purities := ARRAY[NEW.purity];
    IF OLD.purity IS DISTINCT FROM NEW.purity THEN
      v_purities := v_purities || OLD.purity;
    END IF;
  ELSE
    v_portfolio := NEW.portfolio_id;
    v_purities := ARRAY[NEW.purity];
  END IF;

  /* Serialise every write to this portfolio. Nothing below is safe without
   * it. */
  PERFORM 1 FROM public.gold_portfolios WHERE id = v_portfolio FOR UPDATE;

  FOREACH v_purity IN ARRAY v_purities
  LOOP
    SELECT COALESCE(SUM(t.signed_weight_g), 0) INTO v_grams
    FROM public.gold_portfolio_transactions t
    WHERE t.portfolio_id = v_portfolio
      AND t.purity = v_purity;

    /*
     * Half a milligram of slack. weight_g is numeric(10,3) and a sum of exact
     * decimals is exact, so this is not floating-point tolerance -- it is room
     * for a sale entered as exactly the whole holding, which must succeed and
     * lands on zero.
     */
    IF v_grams < -0.0005 THEN
      RAISE EXCEPTION 'portfolio.oversell:%:%', v_purity, -v_grams;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.gold_portfolio_transactions_holdings()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS gold_portfolio_transactions_holdings
  ON public.gold_portfolio_transactions;

CREATE TRIGGER gold_portfolio_transactions_holdings
  AFTER INSERT OR UPDATE OR DELETE ON public.gold_portfolio_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.gold_portfolio_transactions_holdings();

-- ---------------------------------------------------------------------------
-- The audit trigger
-- ---------------------------------------------------------------------------

/*
 * The only writer of gold_portfolio_audit. No API role holds INSERT, UPDATE or
 * DELETE on that table, so its append-only property does not rest on the
 * absence of a policy -- the same arrangement as gold_rate_history.
 *
 * No exception handler, and that is the difference between this and the
 * notifiers. They swallow their failures on purpose: a notification that could
 * not be queued must never cost the shop its morning's work. An audit trail is
 * the opposite case -- one that can be skipped without anyone noticing is not
 * one, and would be worse than none, because it would be believed.
 */
CREATE OR REPLACE FUNCTION public.log_gold_portfolio_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.gold_portfolio_audit (
    portfolio_id, transaction_id, action, old_row, new_row, changed_by
  ) VALUES (
    CASE WHEN TG_OP = 'DELETE' THEN OLD.portfolio_id ELSE NEW.portfolio_id END,
    CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END,
    lower(TG_OP),
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END,
    auth.uid()
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.log_gold_portfolio_change()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS gold_portfolio_transactions_history
  ON public.gold_portfolio_transactions;

/* AFTER, so an entry that failed its own constraints leaves no record of
 * having existed, and the record rolls back with the change if the transaction
 * does. That is what keeps a log honest rather than merely full. */
CREATE TRIGGER gold_portfolio_transactions_history
  AFTER INSERT OR UPDATE OR DELETE ON public.gold_portfolio_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.log_gold_portfolio_change();

-- ---------------------------------------------------------------------------
-- What the shop may know, which is a total and nothing else
-- ---------------------------------------------------------------------------

/*
 * Aggregate usage, for one tile on the Customers screen.
 *
 * SECURITY DEFINER here is the PRIVACY-PRESERVING choice rather than the risky
 * one, and it is the only place in this schema where that is true: the
 * underlying rows are unreachable to an administrator by the policies below,
 * and definer rights exist so that a TOTAL is not. It returns no identifier of
 * any kind, no name, no phone and no per-person figure, because there is
 * nothing here for the shop to drill into by design.
 */
CREATE OR REPLACE FUNCTION public.portfolio_usage_summary()
RETURNS TABLE (
  portfolios bigint,
  active_portfolios bigint,
  entries bigint,
  entries_30d bigint,
  total_grams numeric,
  purities jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  /* Definer rights mean this must check for itself. Every other definer
   * function here is scoped by the caller's own sign-in; this one is scoped by
   * nothing, so the gate is the whole of its access control. */
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'portfolio.not_admin';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.gold_portfolios),
    (SELECT count(DISTINCT t.portfolio_id) FROM public.gold_portfolio_transactions t),
    (SELECT count(*) FROM public.gold_portfolio_transactions),
    (SELECT count(*) FROM public.gold_portfolio_transactions t
      WHERE t.created_at >= now() - interval '30 days'),
    /* One figure across every portfolio. A per-person grams column would be a
     * per-person portfolio with extra steps. */
    (SELECT COALESCE(SUM(t.signed_weight_g), 0)::numeric(14, 3)
       FROM public.gold_portfolio_transactions t),
    /* Which purities people actually use, as ENTRY counts and not person
     * counts, so a purity only one person files cannot be read back as "one
     * customer holds 18K". */
    (SELECT COALESCE(jsonb_object_agg(p.purity, p.n), '{}'::jsonb)
       FROM (
         SELECT t.purity, count(*) AS n
         FROM public.gold_portfolio_transactions t
         GROUP BY t.purity
       ) p);
END;
$$;

REVOKE ALL ON FUNCTION public.portfolio_usage_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portfolio_usage_summary() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
--
-- THE ONE PLACE THIS SCHEMA BREAKS ITS OWN PATTERN. Every other policy in this
-- database reads `own row OR public.is_admin()`. There is no is_admin() branch
-- anywhere below, deliberately: the spec is that shop staff see aggregate
-- usage only, and those two cannot both be true. What somebody holds, what
-- they paid for it, and whom they bought it from are not the shop's business.
--
-- The cost is real and was accepted when the audit was reviewed: the shop
-- cannot read, correct or help with an individual portfolio, and
-- portfolio_usage_summary() above is the whole of what an administrator can
-- learn. Privacy, or support. It cannot be both.
--
-- AND THE LIMIT OF THAT CLAIM, so nobody reads more into these policies than
-- they do. They keep staff out of the panel and out of the API. They do not
-- keep out whoever can reset a sign-in's PIN: a password reset through Auth
-- makes that account enterable, and then everything below says yes, because
-- the person asking IS the account. That is equally true of the ledger and is
-- not a hole these policies could close -- it is what holding the keys to an
-- auth project means. The honest statement is that the shop cannot read a
-- portfolio in the ordinary course of its work, not that it could never.

ALTER TABLE public.gold_portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gold_portfolio_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gold_portfolio_audit ENABLE ROW LEVEL SECURITY;

/*
 * Revoke BEFORE granting, and name `authenticated` in the revoke as well as in
 * the grant, which looks redundant and is not.
 *
 * Supabase ships ALTER DEFAULT PRIVILEGES granting ALL on new objects to anon,
 * authenticated and service_role, so a CREATE TABLE arrives with INSERT,
 * UPDATE and DELETE already on it and a later narrow GRANT does not take them
 * away. The silver migration checked this on production and found
 * `authenticated` holding all seven privileges on a view that had only ever
 * been GRANT SELECT'd.
 */
REVOKE ALL ON public.gold_portfolios FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gold_portfolio_transactions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gold_portfolio_audit FROM PUBLIC, anon, authenticated;

/* No INSERT on gold_portfolios: portfolio_ensure() makes the row, so nobody
 * can make one for somebody else. No DELETE: a portfolio goes when its sign-in
 * does, through CASCADE. */
GRANT SELECT, UPDATE ON public.gold_portfolios TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gold_portfolio_transactions TO authenticated;
/* SELECT and nothing else, ever. The trigger is the only writer. */
GRANT SELECT ON public.gold_portfolio_audit TO authenticated;

GRANT ALL ON public.gold_portfolios TO service_role;
GRANT ALL ON public.gold_portfolio_transactions TO service_role;
GRANT SELECT, INSERT ON public.gold_portfolio_audit TO service_role;

DO $$
BEGIN
  -- gold_portfolios -------------------------------------------------------

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolios'
                 AND policyname = 'A signed-in person may read their own portfolio') THEN
    /* Compared directly against auth.uid() rather than through
     * current_portfolio_id(), which would recurse into this same table.
     *
     * (SELECT auth.uid()) rather than a bare call: as a scalar subquery the
     * planner works it out once for the statement instead of once per row,
     * which is what Supabase's own auth_rls_initplan advisory asks for. Every
     * policy below is wrapped the same way, and current_portfolio_id() gains
     * more by it than auth.uid() does: it reads a row. */
    CREATE POLICY "A signed-in person may read their own portfolio" ON public.gold_portfolios
      FOR SELECT TO authenticated
      USING (auth_user_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolios'
                 AND policyname = 'A signed-in person may change their own portfolio settings') THEN
    CREATE POLICY "A signed-in person may change their own portfolio settings" ON public.gold_portfolios
      FOR UPDATE TO authenticated
      USING (auth_user_id = (SELECT auth.uid()))
      WITH CHECK (auth_user_id = (SELECT auth.uid()));
  END IF;

  -- gold_portfolio_transactions -------------------------------------------
  --
  -- USING and WITH CHECK both, on UPDATE. USING decides which rows can be
  -- reached; WITH CHECK decides what they may become. With only the first, a
  -- customer could update a row of their own and set portfolio_id to somebody
  -- else's. The guard trigger refuses that too.

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolio_transactions'
                 AND policyname = 'A signed-in person may read their own portfolio entries') THEN
    CREATE POLICY "A signed-in person may read their own portfolio entries"
      ON public.gold_portfolio_transactions
      FOR SELECT TO authenticated
      USING (portfolio_id = (SELECT public.current_portfolio_id()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolio_transactions'
                 AND policyname = 'A signed-in person may file their own portfolio entries') THEN
    CREATE POLICY "A signed-in person may file their own portfolio entries"
      ON public.gold_portfolio_transactions
      FOR INSERT TO authenticated
      WITH CHECK (portfolio_id = (SELECT public.current_portfolio_id()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolio_transactions'
                 AND policyname = 'A signed-in person may correct their own portfolio entries') THEN
    CREATE POLICY "A signed-in person may correct their own portfolio entries"
      ON public.gold_portfolio_transactions
      FOR UPDATE TO authenticated
      USING (portfolio_id = (SELECT public.current_portfolio_id()))
      WITH CHECK (portfolio_id = (SELECT public.current_portfolio_id()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolio_transactions'
                 AND policyname = 'A signed-in person may remove their own portfolio entries') THEN
    CREATE POLICY "A signed-in person may remove their own portfolio entries"
      ON public.gold_portfolio_transactions
      FOR DELETE TO authenticated
      USING (portfolio_id = (SELECT public.current_portfolio_id()));
  END IF;

  -- gold_portfolio_audit --------------------------------------------------

  /* A person reads their own changes: it is their book, and "what did I
   * change" is a fair question. Nobody writes it but the trigger, and there is
   * no INSERT, UPDATE or DELETE privilege to exercise even if a policy were
   * added by mistake later. */
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'gold_portfolio_audit'
                 AND policyname = 'A signed-in person may read their own portfolio audit') THEN
    CREATE POLICY "A signed-in person may read their own portfolio audit"
      ON public.gold_portfolio_audit
      FOR SELECT TO authenticated
      USING (portfolio_id = (SELECT public.current_portfolio_id()));
  END IF;
END $$;

COMMIT;
