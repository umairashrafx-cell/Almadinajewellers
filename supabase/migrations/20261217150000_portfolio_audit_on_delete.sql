-- Let a portfolio, and the person who owns it, actually be deleted.
--
-- The bug this fixes, found on 17 December before anybody had a portfolio to
-- lose: deleting a portfolio that had entries in it failed, and so did deleting
-- its owner's sign-in, with
--
--   insert or update on table "gold_portfolio_audit" violates foreign key
--   constraint "gold_portfolio_audit_portfolio_id_fkey"
--
-- Deleting the portfolio cascades to its entries. Every deleted entry fires the
-- audit trigger, which writes a history row pointing at the portfolio -- the
-- portfolio that is being deleted, and is already gone by the time the trigger
-- runs. The new row's foreign key has nothing to point at, and the whole delete
-- is refused.
--
-- That blocked three things the design depends on:
--
--   * a person deleting their own account, which Google Play requires of any
--     app that lets people make one;
--   * the shop removing a ledger customer through customer-accounts `delete`,
--     once that customer had a portfolio with entries in it -- the customer row
--     would go and the sign-in would stay, the failure that path already warns
--     about;
--   * the ON DELETE CASCADE from auth.users that the gold_portfolio migration
--     describes as the way an account is closed.
--
-- THE FIX. When an entry goes because its whole portfolio is going, there is
-- nothing to audit: the audit rows are themselves deleted with the portfolio,
-- by the same cascade. So the trigger now skips the history row when the
-- portfolio is no longer there. A single entry deleted from a portfolio that
-- still exists is audited exactly as before.
--
-- Only the function body changes. The trigger, its timing and its grants are
-- untouched.

CREATE OR REPLACE FUNCTION public.log_gold_portfolio_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- The entry is going because its whole portfolio is: nothing to keep a
  -- history of, and nowhere to file it.
  IF TG_OP = 'DELETE'
     AND NOT EXISTS (SELECT 1 FROM public.gold_portfolios p WHERE p.id = OLD.portfolio_id) THEN
    RETURN NULL;
  END IF;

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
