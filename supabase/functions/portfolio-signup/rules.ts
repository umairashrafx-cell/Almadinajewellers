/**
 * The parts of the portfolio sign-up that are decisions rather than plumbing.
 *
 * Kept apart from index.ts for the same reason safepay/protocol.ts is: these
 * are plain functions over strings, the Deno runtime is not needed to check
 * them, and they are the parts where a mistake would not announce itself. An
 * address space one character off from the app's creates accounts nobody can
 * sign in to; a "does it already exist" test that misreads Auth's answer turns
 * every second sign-up into "something went wrong".
 */

/**
 * Where a self-made account is filed in Auth.
 *
 * Must stay identical to PORTFOLIO_EMAIL_DOMAIN in src/lib/portfolio-account.ts,
 * which is what the app signs in with; rules.test.ts holds the two together. It
 * must NEVER be the ledger's customers.<domain>: that space belongs to the
 * counter, and the whole point of this function is that a stranger cannot
 * reach it.
 */
export const EMAIL_DOMAIN = "portfolio.almadinajeweller.com";

/** Six digits, matching PIN_LENGTH in src/lib/customers.ts. */
const PIN = /^\d{6}$/;

/** 92 then nine to twelve digits, the shape normaliseCustomerPhone() produces. */
const PHONE = /^92[0-9]{9,12}$/;

export type Signup = { email: string; pin: string };

/**
 * The request body, or null when it is not one this will act on.
 *
 * The number arrives already normalised by the app. It is checked rather than
 * normalised again, as customer-accounts does: a number this cannot place is a
 * bug in the caller, and quietly repairing it would open an account under a
 * number nobody typed.
 */
export function readSignup(body: unknown): Signup | null {
  if (!body || typeof body !== "object") return null;

  const { phone, pin } = body as { phone?: unknown; pin?: unknown };
  if (typeof phone !== "string" || typeof pin !== "string") return null;

  const number = phone.trim();
  if (!PHONE.test(number) || !PIN.test(pin)) return null;

  return { email: `${number}@${EMAIL_DOMAIN}`, pin };
}

/**
 * The caller's address, as the throttle in the database will count it.
 *
 * The first entry of x-forwarded-for, which is what check_request() reads for
 * the site's open forms, so the two limits judge an address the same way. It
 * can be forged by anyone who sets the header themselves, which is why the
 * gate also has a ceiling across every address that no header changes.
 *
 * Anything that does not look like an address goes to the database as null,
 * where it is not counted per address but still counts against the ceiling.
 */
export function clientAddress(forwardedFor: string | null): string | null {
  const first = (forwardedFor ?? "").split(",")[0]?.trim() ?? "";
  if (!first || first.length > 45) return null;
  return /^[0-9a-fA-F:.]+$/.test(first) ? first : null;
}

/**
 * Whether createUser refused because the address is already taken.
 *
 * Auth says so with a code on current versions and only in the message on
 * older ones, so both are read. Anything else is a real failure and must not be
 * reported as "you already have an account", which would send somebody to a
 * sign-in that cannot work.
 */
export function alreadyRegistered(error: { code?: unknown; message?: unknown } | null): boolean {
  if (!error) return false;
  if (error.code === "email_exists" || error.code === "user_already_exists") return true;
  return (
    typeof error.message === "string" &&
    /already (been )?registered|already exists/i.test(error.message)
  );
}

/**
 * What the app is told, as a code it matches on and never as a sentence.
 *
 * The wording the person reads lives in the app, in Roman Urdu, beside the
 * rest of the sign-in's wording. Matching on a sentence here would mean it
 * could never be improved without breaking every installed copy.
 */
export type Outcome = "created" | "invalid" | "exists" | "throttled" | "busy" | "failed";

export const STATUS: Record<Outcome, number> = {
  created: 200,
  invalid: 400,
  exists: 409,
  throttled: 429,
  busy: 503,
  failed: 500,
};
