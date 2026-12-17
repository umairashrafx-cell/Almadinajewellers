-- Let the throttle's refusal reach the customer as a 429, as it was meant to.
--
-- The bug this fixes, found on 17 December while running the portfolio race
-- test (scripts/portfolio-race.mjs), which went over the write limit: the
-- client did not get the throttle's answer. It got
--
--   500  PGRST121  Could not parse JSON in the "RAISE SQLSTATE 'PGRST'" error
--
-- check_request (the request_throttle migration) refuses with RAISE sqlstate
-- 'PGRST', whose DETAIL PostgREST reads as {status, status_text, headers}.
-- `headers` is required, not optional -- PostgREST's own parser
-- (src/PostgREST/Error.hs, PgRaiseErrDetails, v14.5) reads it with `.:` --
-- and the throttle never sent it. So every refusal since the throttle went in
-- has been a 500 with PostgREST's message, and throttleMessage in
-- src/lib/throttle.ts, which matches code "throttled", never saw one: a
-- customer who was refused read "try again" instead of "wait a few minutes,
-- or send it on WhatsApp".
--
-- THE FIX. An empty `headers` object in the detail. Nothing else: the limits,
-- who is exempt, the log and the message are as they were.
--
-- Only the function body changes. Its grants, and the pre-request setting that
-- points PostgREST at it, are untouched.

CREATE OR REPLACE FUNCTION public.check_request()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public, private, pg_temp
AS $$
DECLARE
  SUBMISSIONS constant integer := 10;
  WRITES constant integer := 200;
  WINDOW_ constant interval := interval '10 minutes';

  req_method text;
  req_path text;
  req_role text;
  req_ip inet;

  recent integer;
  recent_submissions integer;
  tight boolean;
  block boolean := false;
BEGIN
  /*
   * Everything that decides happens inside this block, and anything it does
   * not expect lets the request through.
   *
   * This function sits in front of every write the site makes. A throttle
   * that stops working is a nuisance; a throttle that throws is the shop
   * unable to take an order, so the only way out of here is the deliberate
   * refusal at the bottom.
   */
  BEGIN
    req_method := current_setting('request.method', true);

    -- Reads are not limited. They cannot be: GET and HEAD run read-only and
    -- may be served by a replica, which cannot write the log.
    IF req_method IS NULL OR req_method IN ('GET', 'HEAD') THEN
      RETURN;
    END IF;

    req_role := current_setting('request.jwt.claims', true)::json ->> 'role';

    -- Our own server, which the edge functions use to write the market board.
    IF req_role = 'service_role' THEN
      RETURN;
    END IF;

    req_ip := nullif(
      split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1),
      ''
    )::inet;

    -- No address to count against. Rather than put every such request in one
    -- shared bucket — which would have them throttle each other — this lets
    -- them past. An unenforced limit is better than one that fires at random.
    IF req_ip IS NULL THEN
      RETURN;
    END IF;

    /*
     * The open forms. Matched on the end of the path, because what PostgREST
     * reports depends on how the request reached it.
     *
     * Push registration is deliberately not here. The app registers its token
     * on launch, and somebody opening the app ten times while watching the
     * rate is a good customer, not an attack. It is still covered by WRITES.
     */
    req_path := coalesce(current_setting('request.path', true), '');
    tight := req_path LIKE '%/enquiries'
          OR req_path LIKE '%/rpc/place_order'
          OR req_path LIKE '%/rpc/submit_custom_order'
          OR req_path LIKE '%/rpc/submit_review'
          OR req_path LIKE '%/rpc/subscribe_newsletter';

    SELECT count(*), count(*) FILTER (WHERE r.submission)
      INTO recent, recent_submissions
      FROM private.request_log r
     WHERE r.ip = req_ip
       AND r.at > now() - WINDOW_;

    IF (tight AND recent_submissions >= SUBMISSIONS) OR recent >= WRITES THEN
      block := true;

      -- The shop's own people are never the problem, and an afternoon of
      -- cataloguing is exactly the shape of traffic this would otherwise stop.
      -- Asked only here, so the usual request never pays for the question.
      BEGIN
        IF public.is_admin() THEN
          block := false;
        END IF;
      EXCEPTION WHEN others THEN
        NULL;
      END;
    END IF;

    IF NOT block THEN
      INSERT INTO private.request_log (ip, path, submission)
      VALUES (req_ip, left(req_path, 200), coalesce(tight, false));
    END IF;

    -- Swept now and then rather than on a schedule: the log is only ever read
    -- over the last few minutes, and an hour of it is already generous.
    IF random() < 0.01 THEN
      DELETE FROM private.request_log WHERE at < now() - interval '1 hour';
    END IF;
  EXCEPTION WHEN others THEN
    /*
     * Something unforeseen — a header in a shape nobody expected, the log
     * table gone. Let the request through and leave the shop working.
     */
    block := false;
  END;

  /*
   * PostgREST hands this JSON back to the browser as the error body, so what
   * is written here is what the customer reads. `code` travels with it, which
   * is what the site matches on — see throttleMessage in src/lib/throttle.ts.
   * Matching on the sentence would mean the wording could never be improved.
   */
  IF block THEN
    RAISE sqlstate 'PGRST' USING
      message = json_build_object(
        'code', 'throttled',
        'message', 'Too many requests from this connection. Please wait a few minutes and try again, or send it to us on WhatsApp.'
      )::text,
      detail = json_build_object(
        'status', 429,
        'status_text', 'Too Many Requests',
        'headers', json_build_object()
      )::text;
  END IF;
END;
$$;
