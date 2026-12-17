-- How many My Gold Portfolio accounts may be opened, and how fast.
--
-- Anybody may open a portfolio (the owner decided that on 17 December), and
-- they do it through the portfolio-signup Edge Function, which creates the
-- account with the service-role key. That key is not subject to Auth's own
-- sign-up limits, so without something here one script could open accounts as
-- fast as it could ask -- filling auth.users, and sitting on numbers whose real
-- owners would then be told "this number already has an account". This is the
-- limit, and the function refuses to create anything without asking it first.
--
-- TWO LIMITS, because either alone fails.
--
--   PER_ADDRESS  attempts from one address in an hour. Counted on attempts, not
--                on accounts made, so asking "does this number have one?" over
--                and over costs the same as opening them. The address is the
--                first entry of x-forwarded-for, which a script can forge.
--   OVERALL      portfolio accounts opened in the last hour, from everywhere.
--                No header changes this one, so it is the limit that holds.
--
-- Both are judgement calls, not measurements, and each is one number in one
-- place. The overall ceiling is set well above anything a launch announcement
-- should bring: if real people are ever told to wait, raise it. Mandi Bahauddin
-- puts a great many phones behind few addresses, which is the same caution
-- check_request() gives for the open forms.
--
-- WHERE THE COUNT IS KEPT. In private.request_log, the throttle's own table,
-- under a path of its own. That table is outside the exposed schemas, is swept
-- by check_request() of anything older than an hour, and is read here only over
-- the last hour. These rows also count, a little, toward that address's general
-- write ceiling for the Data API -- ten at most, against two hundred.
--
-- WHO MAY CALL IT. Only service_role, which is to say only the function. A
-- browser that could call it could spend somebody else's address's allowance.

CREATE OR REPLACE FUNCTION public.portfolio_signup_gate(p_ip text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  PER_ADDRESS constant integer := 10;
  OVERALL constant integer := 200;
  WINDOW_ constant interval := interval '1 hour';

  v_ip inet;
  v_recent integer;
BEGIN
  -- Anything that is not an address is counted only against the ceiling.
  BEGIN
    v_ip := nullif(btrim(p_ip), '')::inet;
  EXCEPTION WHEN others THEN
    v_ip := NULL;
  END;

  SELECT count(*) INTO v_recent
  FROM auth.users u
  WHERE u.email LIKE '%@portfolio.almadinajeweller.com'
    AND u.created_at > now() - WINDOW_;

  IF v_recent >= OVERALL THEN
    RETURN 'busy';
  END IF;

  IF v_ip IS NOT NULL THEN
    SELECT count(*) INTO v_recent
    FROM private.request_log r
    WHERE r.ip = v_ip
      AND r.path = 'fn/portfolio-signup'
      AND r.at > now() - WINDOW_;

    IF v_recent >= PER_ADDRESS THEN
      RETURN 'throttled';
    END IF;

    INSERT INTO private.request_log (ip, path, submission)
    VALUES (v_ip, 'fn/portfolio-signup', false);
  END IF;

  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.portfolio_signup_gate(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_signup_gate(text) TO service_role;
