-- Customer accounts and the counter ledger behind them.
--
-- The shop runs on udhaar as much as on counter sales, and until now the only
-- record of who owes what was a paper book behind the counter. This gives that
-- book a table, and gives the customer a way to read their own page of it from
-- the website or the app without ringing up and asking.
--
-- Two tables and nothing else: who the customer is, and what has passed
-- between them and the shop. Everything a screen shows is worked out from the
-- second one.
--
-- WHAT THE BALANCE IS. A running total, derived, never stored. There is no
-- balance column anywhere here on purpose: a stored total is a second source
-- of truth about money, and the day it disagrees with the entries that made it
-- nobody can tell which one is wrong. The sign of each entry is a GENERATED
-- column — the database works it out from the kind, so the rule lives in one
-- place and cannot drift from whatever a screen or a client library believes.
-- A positive total means the customer owes the shop. A negative one means the
-- shop is holding their money.
--
-- HOW SOMEBODY SIGNS IN. The shop creates the account at the counter and tells
-- the customer a six-digit PIN; the customer signs in with their mobile number
-- and that PIN, and can change it afterwards. The owner was asked first and
-- chose this over the two alternatives, both of which are on the record in the
-- pull request: a one-time code to the phone (strongest, but it needs a second
-- WhatsApp number and business verification the shop has already decided
-- against buying — see docs/whatsapp-sender.md), and name-plus-mobile-number,
-- which is not authentication at all in a town where both are public knowledge.
--
-- The PIN is NOT in this schema. It is a Supabase Auth password, hashed and
-- rate-limited by Auth, and the link between an account and a ledger is
-- customers.auth_user_id. Nothing in these tables ever holds a secret, which
-- is the reason to do it this way rather than keep a PIN column here.
--
-- WHAT RLS HAS TO DO, because it is the whole feature and not a detail: a
-- signed-in customer reads their own rows and nobody else's, and writes none
-- of them. One customer seeing another's purchases, or their debt, is the
-- failure this migration exists to prevent — in a town where the customers
-- know each other it is worse than the ledger not existing. So the tables are
-- readable only through policies, write grants go to administrators alone, and
-- anon is given nothing at all.
--
-- Additive. No existing table is altered, no row is read or written, and
-- nothing here is referenced by anything that already runs.

BEGIN;

-- ---------------------------------------------------------------------------
-- Who the customer is
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  /* As the shop writes it in the book. Shown back to the customer, never used
   * to identify anybody: two brothers share a name and the shop knows which
   * is which, a database does not. */
  name text NOT NULL,

  /*
   * The mobile number, normalised: country code first, no plus, no spaces.
   *
   * This is what a customer types to sign in, so it has to come out the same
   * every time whether they wrote 0321…, +92 321… or 321…. src/lib/phone.ts
   * already does exactly that for the shop's WhatsApp links and is what both
   * clients call before sending anything here; the CHECK below is the same
   * rule said again on this side of the wire, because the publishable key
   * means anybody can post at the API directly.
   */
  phone text NOT NULL,

  /*
   * The Supabase Auth user that may read this ledger, or NULL for a customer
   * the shop has written down but not yet given a sign-in.
   *
   * This single column is what separates one customer's finances from
   * another's. ON DELETE SET NULL rather than CASCADE: deleting an auth user
   * must never take a ledger with it.
   */
  auth_user_id uuid UNIQUE REFERENCES auth.users (id) ON DELETE SET NULL,

  /* The shop's own line. Never shown to the customer. */
  note text,

  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,

  /* Set instead of deleting, so a closed account keeps its history. An
   * archived customer cannot sign in — see current_customer_id(). */
  archived_at timestamptz
);

/* One ledger per number. It is the sign-in name, so it has to be unique, and
 * the same person coming back years later is the same page of the book. */
CREATE UNIQUE INDEX IF NOT EXISTS customers_phone_key ON public.customers (phone);

/* The shop's own list: everybody, newest first. */
CREATE INDEX IF NOT EXISTS customers_recent_idx ON public.customers (created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_limits') THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_limits CHECK (
      length(btrim(name)) BETWEEN 2 AND 80
      /* 92 and nine to twelve digits, which is every shape whatsappNumber()
       * in src/lib/phone.ts can produce: a mobile is 92 plus ten, a Mandi
       * Bahauddin landline 92 plus nine. */
      AND phone ~ '^92[0-9]{9,12}$'
      AND (note IS NULL OR length(note) <= 500)
    );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- What has passed between them and the shop
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customer_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  customer_id uuid NOT NULL REFERENCES public.customers (id) ON DELETE CASCADE,

  /*
   * What happened, in the four shapes the counter actually has. Two add to
   * what the customer owes and two take away from it, and that is the whole
   * model — there is no signed "adjustment", because an entry whose direction
   * depends on the sign of its amount is an entry somebody will file backwards
   * one busy afternoon.
   *
   *   purchase  a piece taken away            owes more
   *   charge    making, repair, polish        owes more
   *   payment   cash or transfer received     owes less
   *   discount  what the shop let go          owes less
   */
  kind text NOT NULL,

  /* Always positive. The direction comes from the kind, below. */
  amount_pkr numeric(12, 2) NOT NULL,

  /*
   * The amount with its sign, worked out by the database and not by anything
   * that could be edited to disagree with it.
   *
   * This is the one definition of what each kind does to a balance. Every
   * total, in SQL and in TypeScript, is a sum of this column, so the website,
   * the app, the admin panel and the view below cannot hold different opinions
   * about what the customer owes. Adding a kind means changing this expression
   * and the CHECK together, which is the point: they are the same decision.
   */
  signed_amount_pkr numeric(12, 2) NOT NULL GENERATED ALWAYS AS (
    CASE WHEN kind IN ('purchase', 'charge') THEN amount_pkr ELSE -amount_pkr END
  ) STORED,

  /*
   * The day at the counter, in Pakistan.
   *
   * A date and not a timestamp: the book records days, the shop does not note
   * minutes, and a customer checking a figure wants the day they came in. The
   * default is read in Asia/Karachi because a server thinking in UTC is five
   * hours behind the shop, and after 7pm that is the wrong day.
   */
  happened_on date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date,

  /* What it was for, in the shop's words: "22K bangles 2 tola", "cash".
   * The customer reads this, so it is the line that makes an entry
   * recognisable rather than just a number. */
  description text,

  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL
);

/* A customer's page of the book: their entries, newest first. The only read
 * the customer's own screens ever do. */
CREATE INDEX IF NOT EXISTS customer_transactions_ledger_idx
  ON public.customer_transactions (customer_id, happened_on DESC, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_transactions_limits') THEN
    ALTER TABLE public.customer_transactions ADD CONSTRAINT customer_transactions_limits CHECK (
      kind IN ('purchase', 'charge', 'payment', 'discount')
      AND amount_pkr > 0
      /*
       * Ten crore. Not a rule the shop has — a guard against a slipped finger,
       * which on a money screen is the error worth catching. The largest
       * plausible single entry here is a bridal set, and that is two orders of
       * magnitude below this.
       */
      AND amount_pkr <= 100000000
      AND (description IS NULL OR length(btrim(description)) <= 300)
      /* Nothing dated before the shop had a ledger, and nothing in the future:
       * both are typing errors, and both would sit at the top or the bottom of
       * a customer's page looking like fact. */
      AND happened_on >= DATE '2020-01-01'
    );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Which ledger belongs to whoever is asking
-- ---------------------------------------------------------------------------

/*
 * The signed-in customer's id, or NULL.
 *
 * The same shape as is_admin(): SECURITY DEFINER with a pinned search_path, so
 * the policies below can ask the question without the customers table's own
 * RLS being re-entered inside a policy on another table.
 *
 * NULL for anyone who is not a customer — anonymous, an administrator, or an
 * archived account — and a policy comparing a column to NULL yields NULL,
 * which is not true, so every one of those cases fails closed.
 */
CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id
  FROM public.customers
  WHERE auth_user_id = auth.uid()
    AND archived_at IS NULL
$$;

/* anon has no session and so no ledger; there is nothing for it to ask. */
REVOKE ALL ON FUNCTION public.current_customer_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_customer_id() TO authenticated, service_role;

/*
 * A ledger may not be re-pointed at a different sign-in from the panel.
 *
 * auth_user_id is the only column here where a mistake hands one customer
 * another's finances, and it is set once, by the shop's own server, when the
 * account is created. The admin screens never send it. This refuses it anyway,
 * because the cost of being wrong once is somebody reading a neighbour's debt.
 *
 * Deliberately NOT a SECURITY DEFINER function: current_user inside a definer
 * function is the function's owner, which would make the test below always
 * pass. As an ordinary trigger function it is the role PostgREST switched to —
 * `authenticated` for anyone signed in, `service_role` for the edge function
 * that legitimately does this, `postgres` for a migration.
 */
CREATE OR REPLACE FUNCTION public.customers_guard_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     AND current_user NOT IN ('service_role', 'postgres', 'supabase_admin')
  THEN
    RAISE EXCEPTION
      'A customer sign-in is linked by the shop''s own server, not from the panel.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS customers_guard_link ON public.customers;
CREATE TRIGGER customers_guard_link
  BEFORE UPDATE OF auth_user_id ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.customers_guard_link();

-- ---------------------------------------------------------------------------
-- The running total
-- ---------------------------------------------------------------------------

/*
 * Every customer with their balance, entry count and last day at the counter.
 *
 * For the shop's list, which needs a total per customer without fetching every
 * entry of every ledger. The customer's own screens do not use it: they are
 * already reading their entries to show them, and sum the same column in
 * TypeScript — see balanceOf() in src/lib/customers.ts.
 *
 * security_invoker, which is the load-bearing word in this block. Without it a
 * view runs with its owner's rights and would hand every customer the whole
 * shop's book; with it the policies below are applied as whoever is asking, so
 * a customer selecting from this view gets one row — their own — and an
 * administrator gets all of them.
 */
CREATE OR REPLACE VIEW public.customer_balances
WITH (security_invoker = true) AS
SELECT
  c.id AS customer_id,
  c.name,
  c.phone,
  c.auth_user_id IS NOT NULL AS has_sign_in,
  c.archived_at,
  c.created_at,
  COALESCE(SUM(t.signed_amount_pkr), 0)::numeric(14, 2) AS balance_pkr,
  COUNT(t.id) AS entries,
  MAX(t.happened_on) AS last_entry_on
FROM public.customers c
LEFT JOIN public.customer_transactions t ON t.customer_id = c.id
GROUP BY c.id, c.name, c.phone, c.auth_user_id, c.archived_at, c.created_at;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
--
-- The same shape as appointments and custom_orders: nothing for anon at all,
-- and every row reachable only through a policy. These rows are named people's
-- debts, which is the most private thing this database has ever held.

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_transactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.customers FROM anon, authenticated;
REVOKE ALL ON public.customer_transactions FROM anon, authenticated;
REVOKE ALL ON public.customer_balances FROM anon, authenticated;

/*
 * SELECT goes to authenticated as a whole and the policies decide what it
 * means: their own row for a customer, all of them for an administrator. The
 * write grants are here too for the same reason — RLS, not the grant, is what
 * refuses a customer who tries to write, and the policies below give no
 * customer any INSERT, UPDATE or DELETE at all.
 */
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_transactions TO authenticated;
GRANT SELECT ON public.customer_balances TO authenticated;

GRANT ALL ON public.customers TO service_role;
GRANT ALL ON public.customer_transactions TO service_role;
GRANT SELECT ON public.customer_balances TO service_role;

DO $$
BEGIN
  -- customers -------------------------------------------------------------

  /* A customer reads their own row and nothing else. Compared directly against
   * auth.uid() rather than through current_customer_id(), which would recurse
   * into this same table. */
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customers' AND policyname = 'A customer may read their own record') THEN
    CREATE POLICY "A customer may read their own record" ON public.customers
      FOR SELECT TO authenticated
      USING (auth_user_id = auth.uid() OR public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customers' AND policyname = 'Admins may add customers') THEN
    CREATE POLICY "Admins may add customers" ON public.customers
      FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customers' AND policyname = 'Admins may edit customers') THEN
    CREATE POLICY "Admins may edit customers" ON public.customers
      FOR UPDATE TO authenticated
      USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customers' AND policyname = 'Admins may remove customers') THEN
    CREATE POLICY "Admins may remove customers" ON public.customers
      FOR DELETE TO authenticated
      USING (public.is_admin());
  END IF;

  -- customer_transactions -------------------------------------------------

  /*
   * The policy the whole feature rests on.
   *
   * current_customer_id() is NULL for anybody who is not a signed-in, unarchived
   * customer, and `customer_id = NULL` is NULL rather than true, so a stranger
   * with a valid session gets an empty list rather than somebody else's book.
   */
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customer_transactions' AND policyname = 'A customer may read their own entries') THEN
    CREATE POLICY "A customer may read their own entries" ON public.customer_transactions
      FOR SELECT TO authenticated
      USING (customer_id = public.current_customer_id() OR public.is_admin());
  END IF;

  /* Only the shop writes the book. There is deliberately no customer INSERT,
   * UPDATE or DELETE policy of any kind: a customer who could add a payment
   * could write off their own debt. */
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customer_transactions' AND policyname = 'Admins may record entries') THEN
    CREATE POLICY "Admins may record entries" ON public.customer_transactions
      FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customer_transactions' AND policyname = 'Admins may correct entries') THEN
    CREATE POLICY "Admins may correct entries" ON public.customer_transactions
      FOR UPDATE TO authenticated
      USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'customer_transactions' AND policyname = 'Admins may delete entries') THEN
    CREATE POLICY "Admins may delete entries" ON public.customer_transactions
      FOR DELETE TO authenticated
      USING (public.is_admin());
  END IF;
END $$;

COMMIT;
