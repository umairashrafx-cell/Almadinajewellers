/**
 * Opening a My Gold Portfolio account, for anybody, without the counter.
 *
 * Runs as a Supabase Edge Function (Deno), called from the app's sign-up
 * screen with a mobile number and a six-digit PIN. It creates the Auth user and
 * nothing else; the app signs in straight afterwards with the same two things,
 * and its portfolio is opened on first use by portfolio_ensure().
 *
 * WHY A FUNCTION AND NOT supabase.auth.signUp(). Public sign-up lets the caller
 * choose the address. Then nothing but the app's own code keeps a self-made
 * account out of the ledger's space, <number>@customers.<the shop's domain>,
 * and a person who can call Auth directly is not using the app's code. So this
 * design REQUIRES the project's public sign-up to be off, and this function is
 * what replaces it: here the address is built from a domain fixed in rules.ts,
 * the request cannot name one, and the one key that can create any account at
 * all never leaves the server. It also means no confirmation mail is attempted
 * to a domain that has no mailbox: the account is confirmed as it is made, the
 * way customer-accounts makes the ledger's.
 *
 * NOTHING IS CONFIGURED. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
 * injected by the platform, as for customer-accounts.
 *
 * WHO MAY CALL IT. Anybody: a person signing up has no session to show. So the
 * gateway's JWT check is off for this function (supabase/config.toml; deploy
 * with --no-verify-jwt), and what stands in its place is the gate in the
 * database, portfolio_signup_gate(), which is asked before anything is created
 * and which fails closed. That is the opposite of check_request(), which lets a
 * request through when it cannot decide -- that one stands in front of the
 * shop's orders, and this one in front of an account factory.
 *
 * WHAT IT SAYS. A code the app matches on (rules.ts, Outcome), and never the
 * PIN, which is not logged, not returned and not stored anywhere but Auth's
 * password hash. It does say when a number already has a portfolio: a sign-up
 * form that will not is one nobody can get past, and the gate limits how often
 * anybody can ask.
 */

declare const Deno: { env: { get(key: string): string | undefined } };

import { createClient } from "jsr:@supabase/supabase-js@2";

import { alreadyRegistered, clientAddress, type Outcome, readSignup, STATUS } from "./rules.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const answer = (code: Outcome) =>
  new Response(JSON.stringify({ code }), {
    status: STATUS[code],
    headers: { ...CORS, "Content-Type": "application/json" },
  });

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (request.method !== "POST") return answer("invalid");

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      console.error("[portfolio-signup] missing platform environment");
      return answer("failed");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return answer("invalid");
    }

    /* Checked before the database is asked anything, so a malformed request
     * costs nobody's allowance and opens nothing. */
    const signup = readSignup(body);
    if (!signup) return answer("invalid");

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: verdict, error: gateError } = await admin.rpc("portfolio_signup_gate", {
      p_ip: clientAddress(request.headers.get("x-forwarded-for")),
    });

    if (gateError) {
      /* Closed, not open: an account factory with its limit unreadable is an
       * account factory with no limit. */
      console.error("[portfolio-signup] gate failed", gateError.message);
      return answer("failed");
    }

    if (verdict === "throttled" || verdict === "busy") return answer(verdict);
    if (verdict !== "ok") {
      console.error("[portfolio-signup] gate gave an unknown answer", verdict);
      return answer("failed");
    }

    const { error: createError } = await admin.auth.admin.createUser({
      email: signup.email,
      password: signup.pin,
      /* Confirmed as it is made. The subdomain has no mailbox, and the person
       * must be able to sign in the moment this returns. */
      email_confirm: true,
    });

    if (createError) {
      if (alreadyRegistered(createError)) return answer("exists");
      console.error("[portfolio-signup] createUser failed", createError.message);
      return answer("failed");
    }

    return answer("created");
  },
};
