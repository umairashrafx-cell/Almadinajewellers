-- ---------------------------------------------------------------------------
-- Silver, and which side of the counter a piece crossed
-- ---------------------------------------------------------------------------
--
-- Three changes, and they are one decision.
--
-- FIRST, SILVER. The shop deals in chandi as well as sona, and a customer who
-- leaves silver is owed silver. So silver_in and silver_out, exactly parallel
-- to the two gold kinds: no money, a weight, and a total of their own. They
-- reuse weight_g rather than adding a second weight column -- an entry is
-- about one metal, and the kind says which -- so the gold total and the silver
-- total are two different sums of the same typed figure.
--
-- SECOND, THE WORD "PURCHASE" CHANGES SIDES. It meant "a piece the customer
-- took away", which is the shop selling. The owner asked for that to be what
-- it sounds like: a purchase is the SHOP buying, from the customer. So
-- `purchase` moves to the credit side and a new `sale` kind takes over the
-- debit side it used to hold.
--
-- That is a change of meaning, not of code, so this migration REFUSES to run
-- if a single `purchase` row already exists. Flipping the sign of entries
-- already shown to a customer would rewrite their book silently, and a ledger
-- that can be rewritten by a deploy is not a ledger. At the time of writing
-- the table is empty, which is the only reason this is a migration and not a
-- months-long reconciliation.
--
-- THIRD, THE TWO KINDS THE NEW ARITHMETIC NEEDS. Once the shop can buy, the
-- book needs to be able to say two more things:
--
--   deduction  kaat held back from what the shop pays for old gold   owes more
--   payout     cash the shop HANDED to the customer                  owes more
--
-- Neither is a nicety. `payment` is money received, so without `payout` a
-- purchase settled in cash has no second half and the customer's credit sits
-- there forever. `discount` reduces what the customer owes, so on a purchase
-- it points the wrong way, and `charge` means making or repair -- calling a
-- kaat a charge would read as a fee the customer never agreed to.
--
-- The counter never types these two directly: the sale form and the purchase
-- form offer a box each, and a filled box files its own linked row. Four boxes
-- on one sale -- value, polish, discount, cash -- become four rows that add up,
-- instead of four columns that have to be added up by whoever reads them next.
--
-- APPLIED TO PRODUCTION ON 2026-12-04, ahead of the merge, because Vercel
-- deploys master at once and the screens read these columns. The guard above
-- did its job on the first attempt: three `purchase` rows from the owner's own
-- testing the day before were still in the table, and the migration refused.
-- He chose to delete those six test entries rather than re-file them, so it
-- went on against an empty ledger after all. DO NOT RUN IT AGAIN.

-- ---------------------------------------------------------------------------
-- The one thing that must not happen quietly
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  purchases bigint;
BEGIN
  SELECT count(*) INTO purchases
  FROM public.customer_transactions
  WHERE kind = 'purchase';

  IF purchases > 0 THEN
    RAISE EXCEPTION
      'Refusing to redefine `purchase`: % existing row(s) carry that kind and mean the opposite. Re-file them as `sale` first, then run this migration.',
      purchases;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- The signs
-- ---------------------------------------------------------------------------

/*
 * A generated expression cannot be altered in place, and both signed columns
 * are read by the balances view, so the view goes first and comes back at the
 * bottom. Recreated rather than replaced because CREATE OR REPLACE VIEW may
 * only append columns -- see the gold migration, which learned that the hard
 * way -- and because a view dropped and rebuilt in one transaction is never
 * observed missing.
 */
DROP VIEW IF EXISTS public.customer_balances;

ALTER TABLE public.customer_transactions
  DROP COLUMN IF EXISTS signed_amount_pkr,
  DROP COLUMN IF EXISTS signed_weight_g;

ALTER TABLE public.customer_transactions
  /*
   * The one definition of what each kind does to a balance. Every total, in
   * SQL and in TypeScript, is a sum of this column, so no two clients can
   * disagree about what a customer owes.
   *
   *   sale       a piece the customer took away          owes more
   *   charge     making, repair, polish                  owes more
   *   deduction  kaat held back on gold bought in        owes more
   *   payout     cash the shop handed over               owes more
   *   purchase   old gold the shop bought                owes less
   *   payment    cash or transfer received               owes less
   *   discount   what the shop let go                    owes less
   *
   * The metal kinds carry amount_pkr = 0 and so land here as zero either way.
   */
  ADD COLUMN signed_amount_pkr numeric(12, 2) NOT NULL GENERATED ALWAYS AS (
    CASE
      WHEN kind IN ('sale', 'charge', 'deduction', 'payout') THEN amount_pkr
      ELSE -amount_pkr
    END
  ) STORED,

  /*
   * Gold, signed. Note the ELSE: a weight on a sale or a payment lands here as
   * zero, which is the no-double-counting rule from the gold migration written
   * where it cannot be worked around. A silver weight is zero here too -- the
   * two metals never share a total.
   */
  ADD COLUMN signed_weight_g numeric(11, 3) NOT NULL GENERATED ALWAYS AS (
    CASE
      WHEN kind = 'gold_in' THEN COALESCE(weight_g, 0)
      WHEN kind = 'gold_out' THEN -COALESCE(weight_g, 0)
      ELSE 0
    END
  ) STORED,

  /* Silver, signed, by the same rule and in the same direction: positive means
   * the shop is holding metal that belongs to the customer. Wider than the
   * gold column because silver is kept in kilograms, not tolas. */
  ADD COLUMN signed_silver_g numeric(12, 3) NOT NULL GENERATED ALWAYS AS (
    CASE
      WHEN kind = 'silver_in' THEN COALESCE(weight_g, 0)
      WHEN kind = 'silver_out' THEN -COALESCE(weight_g, 0)
      ELSE 0
    END
  ) STORED;

-- ---------------------------------------------------------------------------
-- What an entry is allowed to be
-- ---------------------------------------------------------------------------

ALTER TABLE public.customer_transactions
  DROP CONSTRAINT IF EXISTS customer_transactions_limits;

ALTER TABLE public.customer_transactions
  ADD CONSTRAINT customer_transactions_limits CHECK (
    kind IN (
      'sale', 'purchase', 'charge', 'deduction', 'payment', 'payout', 'discount',
      'gold_in', 'gold_out', 'silver_in', 'silver_out'
    )

    AND amount_pkr >= 0
    AND amount_pkr <= 100000000

    /* Never nothing: either rupees moved or metal moved. A blank line in a
     * ledger is a mistake that reads as a fact. */
    AND (amount_pkr > 0 OR COALESCE(weight_g, 0) > 0)

    /* A metal kind is about metal, so it has to carry some. */
    AND (
      kind NOT IN ('gold_in', 'gold_out', 'silver_in', 'silver_out')
      OR COALESCE(weight_g, 0) > 0
    )

    /* A guard against a slipped decimal point, not a rule the shop has. Ten
     * kilograms of gold is about 857 tola, far past anything a customer leaves
     * at a counter; silver is bought by the kilo, so it gets a hundred. */
    AND (
      weight_g IS NULL
      OR (
        weight_g > 0
        AND weight_g <= CASE
          WHEN kind IN ('silver_in', 'silver_out') THEN 100000
          ELSE 10000
        END
      )
    )

    AND (gold_category IS NULL OR length(btrim(gold_category)) BETWEEN 1 AND 40)
    AND (purity IS NULL OR length(btrim(purity)) BETWEEN 1 AND 10)

    AND (description IS NULL OR length(btrim(description)) <= 300)
    AND happened_on >= DATE '2020-01-01'
  );

-- ---------------------------------------------------------------------------
-- The view, with a third total
-- ---------------------------------------------------------------------------

/*
 * security_invoker for the third time and for the same reason: without it this
 * view runs with its owner's rights and hands every customer's balance to
 * anybody who can select from it. It is not inherited -- it has to be restated
 * every time the view is written.
 *
 * Column order is the order it has always had, with silver_g appended, even
 * though a rebuild could have tidied it. Every client selects by name, so the
 * order buys nothing, while a reordering is a diff nobody can check at a
 * glance.
 */
CREATE VIEW public.customer_balances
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
  COALESCE(SUM(t.signed_weight_g), 0)::numeric(13, 3) AS gold_g,
  COALESCE(SUM(t.signed_silver_g), 0)::numeric(14, 3) AS silver_g
FROM public.customers c
LEFT JOIN public.customer_transactions t ON t.customer_id = c.id
GROUP BY c.id, c.name, c.phone, c.auth_user_id, c.archived_at, c.created_at;

/*
 * A fresh view has fresh grants, and a view the panel cannot select from is a
 * blank screen.
 *
 * `authenticated` is in the REVOKE and not only in the GRANT, which looks
 * redundant and is not. Supabase ships ALTER DEFAULT PRIVILEGES granting ALL
 * on new tables to anon, authenticated and service_role, so a CREATE VIEW
 * arrives with INSERT, UPDATE and DELETE already on it and a later GRANT
 * SELECT does not take them away. Checked on production the first time this
 * ran: authenticated held all seven privileges until they were revoked.
 *
 * Nothing could have been written through them -- a view with a GROUP BY is
 * not auto-updatable -- but a privilege nobody meant to grant is not a thing
 * to leave sitting on the table that holds every customer's debt.
 */
REVOKE ALL ON public.customer_balances FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.customer_balances TO authenticated, service_role;
