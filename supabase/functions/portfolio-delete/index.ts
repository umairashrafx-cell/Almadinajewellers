/**
 * Deleting a My Gold Portfolio account, by the person it belongs to.
 *
 * Google Play requires an app that lets people make an account to let them
 * delete it, from inside the app. Deleting a sign-in is a service-role
 * operation that no browser key can do, which is why this is a function: the
 * app's "delete my account" button calls it with the person's own session and
 * nothing else.
 *
 * WHAT IT REMOVES is decided in rules.ts (scopeFor). For somebody who signed
 * up for the portfolio alone, the sign-in itself, and the portfolio, its
 * entries and its history go with it through ON DELETE CASCADE. For a ledger
 * customer or an administrator, the portfolio only: their sign-in belongs to
 * the shop's book and is never touched from here.
 *
 * WHO MAY CALL IT. Somebody signed in, for their own account and nobody
 * else's. The gateway checks the token (verify_jwt is left at its default, so
 * there is no config.toml entry: deploy WITHOUT --no-verify-jwt), and the
 * function then asks Auth whose token it is. No request can name an account:
 * the only account it acts on is the caller's own.
 *
 * NOTHING IS CONFIGURED. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
 * injected by the platform, as for customer-accounts.
 *
 * It depends on the 20261217150000 migration: before it, deleting a portfolio
 * with entries in it failed in the audit trigger.
 */

declare const Deno: { env: { get(key: string): string | undefined } };

import { createClient } from "jsr:@supabase/supabase-js@2";

import { bearer, type Outcome, type Scope, scopeFor, STATUS } from "./rules.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const answer = (code: Outcome, scope?: Scope) =>
  new Response(JSON.stringify(scope ? { code, scope } : { code }), {
    status: STATUS[code],
    headers: { ...CORS, "Content-Type": "application/json" },
  });

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (request.method !== "POST") return answer("failed");

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      console.error("[portfolio-delete] missing platform environment");
      return answer("failed");
    }

    const token = bearer(request.headers.get("Authorization"));
    if (!token) return answer("signed_out");

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    /* Whose token this is, by Auth's own answer. */
    const { data: who, error: whoError } = await admin.auth.getUser(token);
    const user = who?.user;
    if (whoError || !user) return answer("signed_out");

    /* limit(1) rather than maybeSingle(): two ledger rows on one sign-in is
     * still a ledger, and must not turn into a refusal to delete anything. */
    const [ledger, administrator] = await Promise.all([
      admin.from("customers").select("id").eq("auth_user_id", user.id).limit(1),
      admin.from("admin_users").select("user_id").eq("user_id", user.id).limit(1),
    ]);

    /* Unsure whether a ledger or an administrator stands behind this sign-in:
     * refuse rather than guess, because guessing wrong deletes it. */
    if (ledger.error || administrator.error) {
      console.error(
        "[portfolio-delete] lookup failed",
        ledger.error?.message ?? administrator.error?.message,
      );
      return answer("failed");
    }

    const scope = scopeFor({
      email: user.email,
      hasLedger: (ledger.data?.length ?? 0) > 0,
      isAdmin: (administrator.data?.length ?? 0) > 0,
    });

    if (scope === "account") {
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) {
        console.error("[portfolio-delete] deleteUser failed", error.message);
        return answer("failed");
      }
      return answer("deleted", "account");
    }

    const { error } = await admin.from("gold_portfolios").delete().eq("auth_user_id", user.id);
    if (error) {
      console.error("[portfolio-delete] portfolio delete failed", error.message);
      return answer("failed");
    }
    return answer("deleted", "portfolio");
  },
};
