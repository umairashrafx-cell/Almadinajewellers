-- Two writes to one portfolio at the same moment must queue, not deadlock.
--
-- The bug this fixes, found on 17 December by scripts/portfolio-race.mjs, the
-- two-session test the technical plan asks for (§6.3), run against the live
-- database with a throwaway account: in round 11 of 50, two concurrent inserts
-- into one portfolio failed with
--
--   40P01 deadlock detected
--
-- instead of one being saved and the other refused. Nothing was oversold --
-- PostgreSQL rolls one of the two back -- but a refused purchase is wrong (two
-- purchases must both be saved), and the app can only answer a deadlock with
-- "not saved, try again".
--
-- WHY. Every insert takes a FOR KEY SHARE lock on its gold_portfolios row
-- before the holdings trigger runs: the foreign-key check on portfolio_id
-- takes one, and so does the history row the audit trigger writes. The
-- holdings trigger then asked for FOR UPDATE on that same row, and FOR UPDATE
-- conflicts with FOR KEY SHARE. Two inserts that both got their KEY SHARE
-- first each waited for the other to let go: a lock-upgrade deadlock.
--
-- THE FIX. FOR NO KEY UPDATE. It does not conflict with FOR KEY SHARE, so
-- neither insert waits on the other's foreign-key lock; it does conflict with
-- itself, so the second insert still waits for the first to commit and then
-- re-reads the holding -- the serialisation the trigger exists for, unchanged.
-- Nothing changes gold_portfolios.id, so nothing needs the stronger lock.
--
-- Only the lock mode in the function body changes. The trigger, its timing and
-- its grants are untouched.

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
   * it. NO KEY UPDATE, not UPDATE: this statement already holds a KEY SHARE
   * on the row (the foreign-key check), and so may a concurrent one; UPDATE
   * would deadlock against it. */
  PERFORM 1 FROM public.gold_portfolios WHERE id = v_portfolio FOR NO KEY UPDATE;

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
