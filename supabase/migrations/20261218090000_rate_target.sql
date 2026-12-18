-- Tell a phone when the rate reaches the figure it is waiting for.
--
-- My Gold Portfolio, Stage 7 (MY_GOLD_PORTFOLIO_AUDIT.md §8): "a per-device
-- target is a new column and a new comparison inside the existing trigger -- a
-- small, honest addition that needs no identity at all." That is all this is.
--
--   * push_devices gets one target per phone: a karat (24K or 22K, the two
--     figures the rate notification already quotes), a figure per tola, and
--     which way the rate has to go to reach it. The app works the direction
--     out from the board the customer was looking at when they set it: a
--     figure under today's 22K means "tell me when it falls to this".
--   * set_push_preferences takes the target, with defaults that mean "none",
--     so a phone on an older build, which sends four arguments, is unchanged.
--   * The rate trigger posts, beside the published figures, what 24K and 22K
--     stood at just before this save. The notifier compares the two and tells
--     the phones whose target lies between them: the rate CROSSED it.
--
-- Crossed, not "is past". A target is announced the save the rate reaches it
-- and not again every morning it stays there; if the rate goes back and comes
-- through it again, that is news again. So nothing needs remembering per
-- phone, and a phone that sends its choices on every launch cannot re-arm a
-- target by accident.
--
-- Still nothing in push_devices says who holds the phone. The target is a
-- number about the gold rate, not about anybody's gold.
--
-- DEPLOY ORDER. Redeploy notify-enquiry BEFORE applying this, for the reason
-- 20261113120000 gives: the new function on this old database finds no
-- `previous` in what the trigger posts, and no target columns to ask about,
-- and sends exactly what it sends today. The old function on the new database
-- also sends what it sends today and ignores `previous`, so neither order
-- loses a notification -- but function first is the order that is tested.

-- ---------------------------------------------------------------------------
-- The target
-- ---------------------------------------------------------------------------

ALTER TABLE public.push_devices
  ADD COLUMN IF NOT EXISTS rate_target_karat text
    CHECK (rate_target_karat IN ('24K', '22K')),
  -- Whole rupees per tola, as the board is written. The bounds only keep out
  -- what cannot be a gold rate at all.
  ADD COLUMN IF NOT EXISTS rate_target_pkr numeric(12, 0)
    CHECK (rate_target_pkr BETWEEN 1000 AND 100000000),
  -- 'below': tell me when it falls to this. 'above': when it rises to it.
  ADD COLUMN IF NOT EXISTS rate_target_direction text
    CHECK (rate_target_direction IN ('below', 'above'));

-- All three or none: half a target is a target nobody could be told about.
ALTER TABLE public.push_devices
  DROP CONSTRAINT IF EXISTS push_devices_rate_target_whole;

ALTER TABLE public.push_devices
  ADD CONSTRAINT push_devices_rate_target_whole CHECK (
    (rate_target_karat IS NULL) = (rate_target_pkr IS NULL)
    AND (rate_target_pkr IS NULL) = (rate_target_direction IS NULL)
  );

/*
 * set_push_preferences, with the target.
 *
 * Dropped and made again rather than added beside, because PostgREST picks a
 * function by the names of the arguments it is sent. With the four-argument
 * one still there, a call naming four would match both, and PostgREST answers
 * that with an error rather than a guess -- so every phone on today's build
 * would stop being able to save. One function, whose last three arguments
 * default to "no target", answers the old call and the new one.
 *
 * A call without a target clears one. That is right for both callers: an
 * older build has never set one, and this build sends its target every time
 * it sends anything.
 */
DROP FUNCTION IF EXISTS public.set_push_preferences(text, text, text, boolean);

CREATE FUNCTION public.set_push_preferences(
  p_token text,
  p_platform text DEFAULT 'android',
  p_rate_alerts text DEFAULT 'daily',
  p_new_pieces boolean DEFAULT false,
  p_target_karat text DEFAULT NULL,
  p_target_pkr numeric DEFAULT NULL,
  p_target_direction text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
-- Definer rights make an unqualified name a privilege escalation route.
SET search_path = public, pg_temp
AS $$
BEGIN
  -- A value outside the three columns' checks, or only part of a target, is
  -- refused by the table rather than stored as something else.
  INSERT INTO public.push_devices (
    token, platform, rate_alerts, new_pieces,
    rate_target_karat, rate_target_pkr, rate_target_direction
  )
  VALUES (
    btrim(p_token),
    coalesce(nullif(btrim(p_platform), ''), 'android'),
    coalesce(p_rate_alerts, 'daily'),
    coalesce(p_new_pieces, false),
    p_target_karat,
    round(p_target_pkr),
    p_target_direction
  )
  ON CONFLICT (token) DO UPDATE
    SET rate_alerts = EXCLUDED.rate_alerts,
        new_pieces = EXCLUDED.new_pieces,
        rate_target_karat = EXCLUDED.rate_target_karat,
        rate_target_pkr = EXCLUDED.rate_target_pkr,
        rate_target_direction = EXCLUDED.rate_target_direction,
        last_seen_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.set_push_preferences(text, text, text, boolean, text, numeric, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_push_preferences(text, text, text, boolean, text, numeric, text)
  TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- The rate trigger, saying where the rate came from
-- ---------------------------------------------------------------------------

/*
 * 20261113120000's function, with one addition: `previous`, the 24K and 22K
 * per-tola figures just before this save. Everything else is as it was.
 *
 * For the first publish of a day, "before" is the last day on the board before
 * this one -- the figure people last saw. For a later change it is the row as
 * it stood before this UPDATE, from old_rows; a karat this save did not touch
 * is left out, and so cannot be said to have crossed anything.
 *
 * old_rows is read only on the 'gold_rates_update' path, which is reached only
 * for the UPDATE trigger. plpgsql plans a statement when it first runs it, so
 * the INSERT trigger never meets the name (see 20261113120000).
 */
CREATE OR REPLACE FUNCTION public.notify_rates_published()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, pg_temp
AS $$
DECLARE
  v_date date;
  v_rates jsonb;
  v_previous jsonb;
  v_source text;
  function_url text;
  shared_secret text;
BEGIN
  /*
   * Gold only, and the day those gold rows belong to. The karats are the ones
   * GOLD_KARATS lists in src/lib/rates.ts; a fourth one added there belongs
   * here too, in both places it is written.
   */
  SELECT max(rate_date) INTO v_date
    FROM new_rows
   WHERE karat IN ('24K', '23.65K', '22K');

  IF v_date IS NULL THEN
    RETURN NULL;
  END IF;

  -- Only today's board, read in Pakistan rather than in UTC.
  IF v_date <> (now() AT TIME ZONE 'Asia/Karachi')::date THEN
    RETURN NULL;
  END IF;

  -- The notifier first, the day's mark second: see 20261030090000.
  SELECT value INTO function_url FROM public.app_config WHERE key = 'notify_function_url';
  IF function_url IS NULL OR function_url = '' THEN
    RETURN NULL;
  END IF;

  SELECT value INTO shared_secret FROM public.app_config WHERE key = 'notify_secret';

  INSERT INTO public.rate_alerts_sent (rate_date) VALUES (v_date) ON CONFLICT DO NOTHING;

  IF FOUND THEN
    -- The first publish of the day. Everybody who asked for the rate.
    v_source := 'gold_rates';
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM 1
       FROM new_rows n
       JOIN old_rows o ON o.id = n.id
      WHERE n.rate_date = v_date
        AND n.karat IN ('24K', '23.65K', '22K')
        AND n.rate_per_tola_pkr IS DISTINCT FROM o.rate_per_tola_pkr;

    -- Saved again with the gold where it was. Not news to anybody.
    IF NOT FOUND THEN
      RETURN NULL;
    END IF;

    v_source := 'gold_rates_update';
  ELSE
    RETURN NULL;
  END IF;

  /*
   * The figures as published, read back from the table rather than worked out
   * again here. Whatever the notification quotes is what the board says.
   */
  SELECT jsonb_agg(
           jsonb_build_object(
             'karat', karat,
             'per_tola_pkr', rate_per_tola_pkr,
             'per_gram_pkr', rate_per_gram_pkr
           )
           ORDER BY karat
         )
    INTO v_rates
    FROM public.gold_rates
   WHERE rate_date = v_date;

  -- Where 24K and 22K stood just before this save, for the rate targets.
  IF v_source = 'gold_rates' THEN
    SELECT jsonb_agg(
             jsonb_build_object('karat', p.karat, 'per_tola_pkr', p.rate_per_tola_pkr)
             ORDER BY p.karat
           )
      INTO v_previous
      FROM (
        SELECT DISTINCT ON (g.karat) g.karat, g.rate_per_tola_pkr
          FROM public.gold_rates g
         WHERE g.karat IN ('24K', '22K')
           AND g.rate_date < v_date
         ORDER BY g.karat, g.rate_date DESC
      ) p;
  ELSE
    SELECT jsonb_agg(
             jsonb_build_object('karat', o.karat, 'per_tola_pkr', o.rate_per_tola_pkr)
             ORDER BY o.karat
           )
      INTO v_previous
      FROM old_rows o
     WHERE o.rate_date = v_date
       AND o.karat IN ('24K', '22K');
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := function_url,
      body := jsonb_build_object(
        'source', v_source,
        'record', jsonb_build_object(
          'rate_date', v_date,
          'rates', v_rates,
          'previous', coalesce(v_previous, '[]'::jsonb)
        )
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-notify-secret', coalesce(shared_secret, '')
      ),
      timeout_milliseconds := 5000
    );
  EXCEPTION WHEN OTHERS THEN
    -- The rates are published and on the board either way. A notification that
    -- could not be queued must never cost the shop its morning's work.
    RAISE WARNING 'notify_rates_published failed for %: %', v_date, SQLERRM;
  END;

  RETURN NULL;
END;
$$;

-- Never callable as an RPC: see 20261102090000.
REVOKE EXECUTE ON FUNCTION public.notify_rates_published() FROM PUBLIC, anon, authenticated;
