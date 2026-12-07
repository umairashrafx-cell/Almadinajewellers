/**
 * Creating a customer's sign-in, resetting a forgotten PIN, and removing an
 * account for good.
 *
 * Runs as a Supabase Edge Function (Deno), called only from the Customers tab
 * of /admin. It exists for one reason: creating an Auth user and setting
 * somebody else's password are service-role operations, and the service-role
 * key must never reach a browser. Everything else about this feature — reading
 * a ledger, recording an entry, a customer changing their own PIN — goes
 * through the ordinary publishable key and row-level security, and none of it
 * comes through here.
 *
 * Three actions, which are the three things the counter needs:
 *
 *   create     the shop writes down a new customer and gives them a PIN. Makes
 *              the Auth user, then the customers row linked to it.
 *   set-pin    the customer has forgotten theirs. Replaces the password on the
 *              Auth user the customer row already points at, and makes one if
 *              the row has never had a sign-in.
 *   delete     the account should never have existed -- a duplicate, a number
 *              typed wrong. Removes the customers row, which takes the entries
 *              with it through ON DELETE CASCADE, and the Auth user with it.
 *              Here rather than in the browser only because of that Auth user:
 *              the row itself would go under the admin's own policy, but a
 *              sign-in left behind blocks the number from ever being added
 *              again. Closing an account instead is setCustomerArchived, which
 *              is a browser write and keeps the history.
 *
 * NOTHING IS CONFIGURED. SUPABASE_URL, SUPABASE_ANON_KEY and
 * SUPABASE_SERVICE_ROLE_KEY are injected into every Edge Function by the
 * platform, so there is no new secret for the shop to set and no key written
 * down anywhere. If that were not so this function would need the owner to
 * handle a credential, which was a thing to avoid.
 *
 * WHO MAY CALL IT. The gateway requires a valid JWT (verify_jwt is left at its
 * default, so there is no config.toml entry for this function — deploy it
 * WITHOUT --no-verify-jwt). That alone is not enough: any signed-in customer
 * has a valid JWT. So the caller's own token is used to ask the database
 * is_admin(), through a client carrying that token and the publishable key and
 * no more rights than the caller has. The service-role client is built only
 * after that answer comes back true.
 *
 * The PIN is never logged, never returned, and never stored anywhere but Auth's
 * password hash. The errors sent back are deliberately plain for the same
 * reason the sign-in form's are: this is the shop's own screen, but it is on the
 * public internet.
 */

// deno-lint-ignore-file no-explicit-any
declare const Deno: { env: { get(key: string): string | undefined } };

import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * The address a number is filed under in Auth.
 *
 * Must stay identical to customerEmail() in src/lib/customers.ts — the website
 * and the app sign in with that one, and this is what creates the account they
 * sign in to. Changing either without the other orphans every account.
 */
const EMAIL_DOMAIN = "customers.almadinajeweller.com";

/** Six digits, matching PIN_LENGTH in src/lib/customers.ts. */
const PIN = /^\d{6}$/;

/** 92 then nine to twelve digits, matching the CHECK on public.customers. */
const PHONE = /^92[0-9]{9,12}$/;

type Body = {
  action?: unknown;
  name?: unknown;
  phone?: unknown;
  pin?: unknown;
  customer_id?: unknown;
};

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });

    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...CORS, "Content-Type": "application/json" },
      });

    if (request.method !== "POST") return json({ error: "POST only." }, 405);

    if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
      // The platform injects all three. Missing means a local run without them.
      console.error("[customer-accounts] missing platform environment");
      return json({ error: "This function is not configured." }, 500);
    }

    const authorization = request.headers.get("Authorization") ?? "";
    if (!authorization.toLowerCase().startsWith("bearer ")) {
      return json({ error: "Sign in first." }, 401);
    }

    /*
     * The caller's own rights, and nothing more. The publishable key with the
     * caller's token attached: is_admin() answers for whoever that token is,
     * and the answer is the database's rather than this function's.
     */
    const asCaller = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: isAdmin, error: adminError } = await asCaller.rpc("is_admin");

    if (adminError) {
      console.error("[customer-accounts] admin check failed", adminError.message);
      return json({ error: "Could not check this account." }, 500);
    }

    if (isAdmin !== true) return json({ error: "Not an administrator." }, 403);

    let body: Body;
    try {
      body = (await request.json()) as Body;
    } catch {
      return json({ error: "Expected JSON." }, 400);
    }

    const action = text(body.action);
    const pin = text(body.pin);

    /* Only the two actions that set a password need one. `delete` carries no
     * PIN, and checking for one before the action is read would refuse it. */
    if (action === "create" || action === "set-pin") {
      if (!PIN.test(pin)) return json({ error: "The PIN must be six digits." }, 400);
    }

    /* Past the admin check, so it is safe to hold the key that can write Auth. */
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // -----------------------------------------------------------------------
    // create
    // -----------------------------------------------------------------------

    if (action === "create") {
      const name = text(body.name);
      const phone = text(body.phone);

      if (name.length < 2 || name.length > 80) {
        return json({ error: "Please give the customer's name." }, 400);
      }

      /*
       * The number arrives already normalised, by normaliseCustomerPhone() in
       * the panel. Checked again rather than normalised again: a number this
       * function could not place is a bug in the caller, and quietly repairing
       * it here would create an account under a number nobody typed.
       */
      if (!PHONE.test(phone)) {
        return json({ error: "That mobile number is not one this can file." }, 400);
      }

      const { data: existing, error: lookupError } = await admin
        .from("customers")
        .select("id")
        .eq("phone", phone)
        .maybeSingle();

      if (lookupError) {
        console.error("[customer-accounts] lookup failed", lookupError.message);
        return json({ error: "Could not check that number." }, 500);
      }

      if (existing) {
        return json({ error: "That mobile number already has an account." }, 409);
      }

      const email = `${phone}@${EMAIL_DOMAIN}`;

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password: pin,
        /* No confirmation mail is attempted, and none could be delivered: the
         * subdomain has no mailbox. The customer must be able to sign in the
         * moment they leave the counter. */
        email_confirm: true,
      });

      if (createError || !created?.user) {
        console.error("[customer-accounts] createUser failed", createError?.message);
        /* Almost always an Auth user left behind by a customer row that was
         * deleted. Say so, because the fix is to reset the PIN instead. */
        return json(
          { error: "Could not create the sign-in for that number. It may already exist." },
          409,
        );
      }

      const { data: customer, error: insertError } = await admin
        .from("customers")
        .insert({ name, phone, auth_user_id: created.user.id })
        .select("id, name, phone, created_at")
        .single();

      if (insertError) {
        /*
         * The row failed after the Auth user was made. Undo the user rather
         * than leave an account that can sign in and has no ledger to read —
         * and that would block the number from ever being added again.
         */
        await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
        console.error("[customer-accounts] insert failed", insertError.message);
        return json({ error: "Could not save the customer." }, 500);
      }

      return json({ customer });
    }

    // -----------------------------------------------------------------------
    // set-pin
    // -----------------------------------------------------------------------

    if (action === "set-pin") {
      const customerId = text(body.customer_id);
      if (!customerId) return json({ error: "Which customer?" }, 400);

      const { data: customer, error: findError } = await admin
        .from("customers")
        .select("id, phone, auth_user_id")
        .eq("id", customerId)
        .maybeSingle();

      if (findError) {
        console.error("[customer-accounts] find failed", findError.message);
        return json({ error: "Could not find that customer." }, 500);
      }

      if (!customer) return json({ error: "No such customer." }, 404);

      /* A customer written down before sign-ins existed, or one whose Auth user
       * was removed. Give them one now; the alternative is a dead end on the
       * screen with no way out of it. */
      if (!customer.auth_user_id) {
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email: `${customer.phone}@${EMAIL_DOMAIN}`,
          password: pin,
          email_confirm: true,
        });

        if (createError || !created?.user) {
          console.error("[customer-accounts] late createUser failed", createError?.message);
          return json({ error: "Could not create the sign-in." }, 500);
        }

        const { error: linkError } = await admin
          .from("customers")
          .update({ auth_user_id: created.user.id })
          .eq("id", customer.id);

        if (linkError) {
          await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
          console.error("[customer-accounts] link failed", linkError.message);
          return json({ error: "Could not link the sign-in." }, 500);
        }

        return json({ ok: true });
      }

      const { error: updateError } = await admin.auth.admin.updateUserById(customer.auth_user_id, {
        password: pin,
      });

      if (updateError) {
        console.error("[customer-accounts] updateUser failed", updateError.message);
        return json({ error: "Could not set the PIN." }, 500);
      }

      return json({ ok: true });
    }

    // -----------------------------------------------------------------------
    // delete
    // -----------------------------------------------------------------------

    if (action === "delete") {
      const customerId = text(body.customer_id);
      if (!customerId) return json({ error: "Which customer?" }, 400);

      const { data: customer, error: findError } = await admin
        .from("customers")
        .select("id, auth_user_id")
        .eq("id", customerId)
        .maybeSingle();

      if (findError) {
        console.error("[customer-accounts] find failed", findError.message);
        return json({ error: "Could not find that customer." }, 500);
      }

      if (!customer) return json({ error: "No such customer." }, 404);

      /*
       * The row first. Its entries go with it through the cascade, and if this
       * fails nothing has been destroyed -- the customer can still sign in and
       * read the book that is still there. Deleting the Auth user first would
       * leave the opposite: a ledger nobody can reach.
       */
      const { error: deleteError } = await admin.from("customers").delete().eq("id", customer.id);

      if (deleteError) {
        console.error("[customer-accounts] delete failed", deleteError.message);
        return json({ error: "Could not remove that customer." }, 500);
      }

      if (customer.auth_user_id) {
        const { error: authError } = await admin.auth.admin.deleteUser(customer.auth_user_id);

        if (authError) {
          /* Said plainly rather than swallowed: the shop needs to know why
           * adding that number back may refuse. */
          console.error("[customer-accounts] deleteUser failed", authError.message);
          return json(
            {
              error:
                "The customer was removed, but their sign-in was not. Adding that number again may be refused.",
            },
            500,
          );
        }
      }

      return json({ ok: true });
    }

    return json({ error: "Unknown action." }, 400);
  },
};
