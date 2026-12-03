-- ---------------------------------------------------------------------------
-- Gold on the ledger: what a piece was, and what the shop is holding
-- ---------------------------------------------------------------------------
--
-- Two things at once, and they are deliberately separate.
--
-- FIRST, DESCRIPTION. Every entry can now say what the gold was: a category,
-- a purity and a weight. "22K bangles, 2 tola" stops being a line the shop
-- happens to have typed into the description and becomes three fields the
-- screens can lay out and the statement can line up in a column.
--
-- SECOND, A SECOND BALANCE. A customer who leaves gold with the shop is not
-- owed rupees, they are owed GOLD, and converting it to rupees on the day
-- they left it is exactly the argument the ledger is supposed to prevent. So
-- two new kinds, gold_in and gold_out, carry no money at all and move a
-- weight total instead.
--
-- THE RULE THAT KEEPS THEM APART, and the one thing to understand here:
-- ONLY gold_in AND gold_out MOVE THE GOLD BALANCE. A weight recorded on a
-- purchase or a payment is description and nothing else.
--
-- Without that rule the book double-counts, and it is worth seeing how. A
-- customer brings old gold, the shop weighs it, values it at Rs 100,000 and
-- credits them: that is a `payment`, and they are owed Rs 100,000. The gold
-- is the shop's now — it was bought. If the weight on that entry ALSO added
-- to a gold balance, the book would say the shop owes them Rs 100,000 AND
-- holds their tola, which is twice. The shop chooses by choosing the kind:
-- `payment` if the gold was bought, `gold_in` if it is only being held.
--
-- Additive and safe to run against a ledger in use: every new column is
-- nullable, no existing row changes, and the one CHECK that is replaced is
-- replaced by a weaker one. Existing entries keep a NULL weight and count
-- zero gold, which is what they are.
--
-- Applied to production on 2026-12-03, before the pull request merged, because
-- Vercel deploys master at once and the screens read these columns.

-- ---------------------------------------------------------------------------
-- The columns
-- ---------------------------------------------------------------------------

ALTER TABLE public.customer_transactions
  /* The shop's own words for the shape of the piece. Free text rather than an
   * enum because this is a jeweller's vocabulary, not a schema's, and the day
   * the shop needs a word this list does not have should not need a migration.
   * The UI offers a list; the column accepts what the shop types. */
  ADD COLUMN IF NOT EXISTS gold_category text,

  /* "22K", "24K" — written as the board writes them, because the customer
   * reads this next to a rate they have already seen. */
  ADD COLUMN IF NOT EXISTS purity text,

  /* Grams, to a milligram. Grams and not tola because grams are what the
   * scale shows; tola is a presentation of this, worked out once in TypeScript
   * from the same constant the shop's own sheet uses. Storing tola would mean
   * storing a rounded number and recomputing grams from it, which loses the
   * weighing. */
  ADD COLUMN IF NOT EXISTS weight_g numeric(10, 3);

/*
 * The weight with its sign, by the same reasoning as signed_amount_pkr: the
 * database decides what a kind does, so no two clients can disagree.
 *
 * Note the ELSE. A weight on a purchase or a payment lands here as 0, not as
 * itself — that is the no-double-counting rule above, written where it cannot
 * be worked around rather than left to whoever writes the next query.
 */
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'customer_transactions'
      AND column_name = 'signed_weight_g'
  ) THEN
    ALTER TABLE public.customer_transactions
      ADD COLUMN signed_weight_g numeric(11, 3) NOT NULL GENERATED ALWAYS AS (
        CASE
          WHEN kind = 'gold_in' THEN COALESCE(weight_g, 0)
          WHEN kind = 'gold_out' THEN -COALESCE(weight_g, 0)
          ELSE 0
        END
      ) STORED;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- What an entry is allowed to be
-- ---------------------------------------------------------------------------

/*
 * The old constraint said amount_pkr > 0, which was right while every entry
 * was money. A gold_in carries no money, so the floor drops to zero — and a
 * new rule takes over the job the old one was really doing: an entry must be
 * SOMETHING. Either rupees moved or gold moved. An entry with neither is a
 * blank line in a ledger, and a blank line in a ledger is a mistake that
 * reads as a fact.
 */
ALTER TABLE public.customer_transactions
  DROP CONSTRAINT IF EXISTS customer_transactions_limits;

ALTER TABLE public.customer_transactions
  ADD CONSTRAINT customer_transactions_limits CHECK (
    kind IN ('purchase', 'charge', 'payment', 'discount', 'gold_in', 'gold_out')

    AND amount_pkr >= 0
    AND amount_pkr <= 100000000

    /* Never nothing. */
    AND (amount_pkr > 0 OR COALESCE(weight_g, 0) > 0)

    /* A gold kind is about gold, so it has to carry some. */
    AND (kind NOT IN ('gold_in', 'gold_out') OR COALESCE(weight_g, 0) > 0)

    /* Ten kilograms, about 857 tola. Not a rule the shop has: a guard against
     * a slipped decimal point, the same job the ten-crore cap does for money. */
    AND (weight_g IS NULL OR (weight_g > 0 AND weight_g <= 10000))

    AND (gold_category IS NULL OR length(btrim(gold_category)) BETWEEN 1 AND 40)
    AND (purity IS NULL OR length(btrim(purity)) BETWEEN 1 AND 10)

    AND (description IS NULL OR length(btrim(description)) <= 300)
    AND happened_on >= DATE '2020-01-01'
  );

-- ---------------------------------------------------------------------------
-- The view gains a second total
-- ---------------------------------------------------------------------------

/*
 * security_invoker again, and for the same reason as the first time: without
 * it this view runs with its owner's rights and hands every customer's balance
 * to anybody who can select from it. CREATE OR REPLACE keeps the setting only
 * because it is restated here — it is not inherited from the old definition.
 *
 * gold_g is positive when the shop is holding gold for the customer, which is
 * the same direction as balance_pkr being negative: both mean the shop owes
 * them something.
 *
 * It goes LAST in the select list, and not beside balance_pkr where it belongs
 * by meaning. CREATE OR REPLACE VIEW may only append columns: putting a new
 * one in the middle is read as renaming the column that was there, and this
 * migration first failed with "cannot change name of view column entries to
 * gold_g". Dropping the view to get a tidier order would take its grants with
 * it, and the clients all select by name, so the order costs nothing.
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
  MAX(t.happened_on) AS last_entry_on,
  COALESCE(SUM(t.signed_weight_g), 0)::numeric(13, 3) AS gold_g
FROM public.customers c
LEFT JOIN public.customer_transactions t ON t.customer_id = c.id
GROUP BY c.id, c.name, c.phone, c.auth_user_id, c.archived_at, c.created_at;

/* CREATE OR REPLACE VIEW does not carry grants across on every Postgres
 * version, and a view the panel cannot select from is a blank screen. */
REVOKE ALL ON public.customer_balances FROM PUBLIC, anon;
GRANT SELECT ON public.customer_balances TO authenticated, service_role;
