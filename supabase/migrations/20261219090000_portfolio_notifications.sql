-- Tell a customer about their own gold: a weekly summary, and when the board
-- carries their gain across a mark they chose.
--
-- My Gold Portfolio's two personal notifications
-- (MY_GOLD_PORTFOLIO_NOTIFICATIONS_PLAN.md). Everything the shop has sent until
-- now -- the rate, a change to it, new pieces, a rate target -- is about the
-- shop's board or its cases, and push_devices was kept anonymous for exactly
-- that reason. These two are about one person's gold, so the notifier has to
-- know whose gold a phone is watching.
--
--   * push_devices stays as it is: still nothing in it says who holds the
--     phone. The tie is a separate table, portfolio_push_links, one row per
--     phone, which only the customer's own session can create.
--   * A link holds what that phone asked for -- the weekly summary, a gain
--     mark, or both -- and the language to say it in. A link that asks for
--     nothing is deleted rather than kept: it would only record who holds the
--     phone, which is the one thing this is arranged not to keep.
--   * It goes on sign-out (the app calls unlink_portfolio_device), with the
--     portfolio (ON DELETE CASCADE, which covers account deletion), and with
--     the phone's row (ON DELETE CASCADE, which covers a token FCM reports as
--     dead).
--   * The weekly summary rides on the board: the first publish of each week,
--     marked in weekly_summaries_sent the way rate_alerts_sent marks the day.
--     No scheduler and no extension. A week with no board sends nothing.
--   * The gain alert uses Stage 7's rule: the notifier values the customer's
--     gold just before this save and just after, and tells them only when
--     their mark lies between the two. So the trigger now posts `previous` for
--     pathor and per gram as well, and nothing is stored per portfolio.
--
-- DEPLOY ORDER. Redeploy notify-enquiry BEFORE applying this. The new function
-- on the old database finds no links table (it answers "nobody") and no
-- `weekly`, and sends exactly what it sends today. The old function on the new
-- database ignores `weekly`, `week_ago` and the wider `previous`, and its
-- rate targets read only 24K and 22K from it, as before.

-- ---------------------------------------------------------------------------
-- The link
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.portfolio_push_links (
  -- One phone, one gold record: whoever switched it on last.
  device_id uuid PRIMARY KEY REFERENCES public.push_devices (id) ON DELETE CASCADE,
  portfolio_id uuid NOT NULL REFERENCES public.gold_portfolios (id) ON DELETE CASCADE,
  weekly boolean NOT NULL DEFAULT false,
  -- Percent over what was paid: 0 is "back to what I paid".
  gain_mark_pct integer CHECK (gain_mark_pct IN (0, 5, 10, 20)),
  lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ur')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_push_links_asks_for_something
    CHECK (weekly OR gain_mark_pct IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS portfolio_push_links_portfolio_idx
  ON public.portfolio_push_links (portfolio_id);

-- Shut, like push_devices: only the service role and the two functions below.
ALTER TABLE public.portfolio_push_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portfolio_push_links FROM anon, authenticated;
GRANT ALL ON public.portfolio_push_links TO service_role;

/*
 * Ties this phone to the signed-in customer's gold record, or unties it.
 *
 * The session is the whole of the authority: the portfolio is the caller's own
 * (current_portfolio_id answers from auth.uid()), and there is no argument
 * that could name anybody else's.
 *
 * The phone is registered if the shop does not hold it yet, wanting nothing
 * else: somebody can want news of their own gold and not the daily rate. Its
 * other choices are never touched here; those are set_push_preferences'.
 *
 * Asking for nothing deletes the link, and the phone's row with it when that
 * row wants nothing else either.
 */
CREATE OR REPLACE FUNCTION public.link_portfolio_device(
  p_token text,
  p_weekly boolean DEFAULT false,
  p_gain_mark_pct integer DEFAULT NULL,
  p_lang text DEFAULT 'en'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_portfolio uuid;
  v_device uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'portfolio.no_session';
  END IF;

  v_portfolio := public.current_portfolio_id();
  IF v_portfolio IS NULL THEN
    RAISE EXCEPTION 'portfolio.none';
  END IF;

  IF NOT coalesce(p_weekly, false) AND p_gain_mark_pct IS NULL THEN
    PERFORM public.unlink_portfolio_device(p_token);
    RETURN;
  END IF;

  INSERT INTO public.push_devices (token, platform, rate_alerts, new_pieces)
  VALUES (btrim(p_token), 'android', 'off', false)
  ON CONFLICT (token) DO UPDATE SET last_seen_at = now()
  RETURNING id INTO v_device;

  INSERT INTO public.portfolio_push_links (device_id, portfolio_id, weekly, gain_mark_pct, lang)
  VALUES (
    v_device,
    v_portfolio,
    coalesce(p_weekly, false),
    p_gain_mark_pct,
    CASE WHEN p_lang = 'ur' THEN 'ur' ELSE 'en' END
  )
  ON CONFLICT (device_id) DO UPDATE
    SET portfolio_id = EXCLUDED.portfolio_id,
        weekly = EXCLUDED.weekly,
        gain_mark_pct = EXCLUDED.gain_mark_pct,
        lang = EXCLUDED.lang;
END;
$$;

/*
 * Unties this phone from whatever gold record it was watching.
 *
 * No session needed, and that is deliberate: sign-out is exactly when the
 * session may already have lapsed, and knowing the token means being the
 * phone. Untying cannot harm anybody.
 *
 * A row that is left wanting nothing at all goes too, as forget_push_device
 * would: the shop keeps no phone it has nothing to send.
 */
CREATE OR REPLACE FUNCTION public.unlink_portfolio_device(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.portfolio_push_links l
   USING public.push_devices d
   WHERE l.device_id = d.id
     AND d.token = btrim(p_token);

  DELETE FROM public.push_devices
   WHERE token = btrim(p_token)
     AND rate_alerts = 'off'
     AND NOT new_pieces
     AND rate_target_karat IS NULL;
END;
$$;

-- From anon by name as well as from PUBLIC: the project's default privileges
-- grant every new function in public to anon directly, so revoking PUBLIC
-- alone leaves anon able to call it. Harmless here (no session, no link), but
-- only a signed-in customer has any business calling it.
REVOKE ALL ON FUNCTION public.link_portfolio_device(text, boolean, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unlink_portfolio_device(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_portfolio_device(text, boolean, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlink_portfolio_device(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- The week
-- ---------------------------------------------------------------------------

-- One row per week, written by the trigger before it posts: the first board of
-- a week sends the summary, and every later board that week stays quiet.
CREATE TABLE IF NOT EXISTS public.weekly_summaries_sent (
  week_start date PRIMARY KEY,
  sent_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.weekly_summaries_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_summaries_sent FROM anon, authenticated;
GRANT ALL ON public.weekly_summaries_sent TO service_role;

-- ---------------------------------------------------------------------------
-- The rate trigger, saying when it is the week's first board
-- ---------------------------------------------------------------------------

/*
 * 20261218090000's function, with three additions: `weekly`, true on the first
 * board of a week; `week_ago`, the board a week back, posted only then; and a
 * wider `previous`, which now carries pathor and the per-gram figures as well.
 * Everything else is as it was.
 *
 * For the first publish of a day, "before" is the last day on the board before
 * this one -- the figure people last saw. For a later change it is the row as
 * it stood before this UPDATE, from old_rows; a karat this save did not touch
 * is left out, and the notifier reads it as unchanged.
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
  v_weekly boolean := false;
  v_week_ago jsonb;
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

    -- And, once a week, the first publish of the week: the weekly summary.
    -- The week is Pakistan's, Monday first, since v_date is the board's own
    -- date. A week with no board has no first board, and sends nothing.
    INSERT INTO public.weekly_summaries_sent (week_start)
    VALUES (date_trunc('week', v_date)::date)
    ON CONFLICT DO NOTHING;
    v_weekly := FOUND;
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

  /*
   * Where the gold stood just before this save: for the rate targets, which
   * read 24K and 22K, and for the gain alerts, which value a customer's gold
   * the way the app does and so need pathor too. Per gram as well as per
   * tola, because a holding is valued per gram.
   */
  IF v_source = 'gold_rates' THEN
    SELECT jsonb_agg(
             jsonb_build_object(
               'karat', p.karat,
               'per_tola_pkr', p.rate_per_tola_pkr,
               'per_gram_pkr', p.rate_per_gram_pkr
             )
             ORDER BY p.karat
           )
      INTO v_previous
      FROM (
        SELECT DISTINCT ON (g.karat) g.karat, g.rate_per_tola_pkr, g.rate_per_gram_pkr
          FROM public.gold_rates g
         WHERE g.karat IN ('24K', '23.65K', '22K')
           AND g.rate_date < v_date
         ORDER BY g.karat, g.rate_date DESC
      ) p;
  ELSE
    SELECT jsonb_agg(
             jsonb_build_object(
               'karat', o.karat,
               'per_tola_pkr', o.rate_per_tola_pkr,
               'per_gram_pkr', o.rate_per_gram_pkr
             )
             ORDER BY o.karat
           )
      INTO v_previous
      FROM old_rows o
     WHERE o.rate_date = v_date
       AND o.karat IN ('24K', '23.65K', '22K');
  END IF;

  /*
   * For the weekly summary, the board a week ago: the first one on or after
   * the same day last week. Not the first board of last week, which can be
   * nearly a fortnight back when this week's first board comes late.
   */
  IF v_weekly THEN
    SELECT jsonb_agg(
             jsonb_build_object(
               'karat', g.karat,
               'per_tola_pkr', g.rate_per_tola_pkr,
               'per_gram_pkr', g.rate_per_gram_pkr
             )
             ORDER BY g.karat
           )
      INTO v_week_ago
      FROM public.gold_rates g
     WHERE g.karat IN ('24K', '23.65K', '22K')
       AND g.rate_date = (
         SELECT min(w.rate_date)
           FROM public.gold_rates w
          WHERE w.rate_date >= v_date - 7
            AND w.rate_date < v_date
       );
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := function_url,
      body := jsonb_build_object(
        'source', v_source,
        'record', jsonb_build_object(
          'rate_date', v_date,
          'rates', v_rates,
          'previous', coalesce(v_previous, '[]'::jsonb),
          'weekly', v_weekly,
          'week_ago', coalesce(v_week_ago, '[]'::jsonb)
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
