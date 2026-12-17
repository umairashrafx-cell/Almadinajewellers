/**
 * What "delete my account" removes, decided apart from the plumbing so it can
 * be tested without Deno.
 *
 * There are two kinds of people with a portfolio, and the same button must not
 * do the same thing to both:
 *
 *   * somebody who signed up for the portfolio alone, at
 *     <number>@portfolio.<domain>. The sign-in exists only for the portfolio,
 *     so deleting the account means deleting the sign-in, and the portfolio
 *     goes with it through ON DELETE CASCADE.
 *   * a ledger customer, or an administrator, who also keeps a portfolio. Their
 *     sign-in belongs to the shop's book, which this feature must never touch.
 *     For them it deletes the portfolio and leaves the sign-in alone.
 *
 * The sign-in is removed only when all three agree: the address is in the
 * portfolio's space, no ledger row points at it, and it is not an
 * administrator. Any one of them saying otherwise keeps it. A mistake in that
 * direction leaves a sign-in with an empty portfolio behind it, which can be
 * deleted again; a mistake in the other direction takes somebody's ledger
 * access away.
 */

/** Must equal EMAIL_DOMAIN in ../portfolio-signup/rules.ts; the test holds them together. */
export const PORTFOLIO_DOMAIN = "portfolio.almadinajeweller.com";

export type Scope = "account" | "portfolio";

export function scopeFor(input: {
  email: string | null | undefined;
  hasLedger: boolean;
  isAdmin: boolean;
}): Scope {
  const email = (input.email ?? "").trim().toLowerCase();
  const inPortfolioSpace = email.endsWith(`@${PORTFOLIO_DOMAIN}`);
  return inPortfolioSpace && !input.hasLedger && !input.isAdmin ? "account" : "portfolio";
}

/** The caller's access token, or null when the header does not carry one. */
export function bearer(header: string | null): string | null {
  const match = /^bearer\s+(\S+)$/i.exec((header ?? "").trim());
  return match?.[1] ?? null;
}

export type Outcome = "deleted" | "signed_out" | "failed";

export const STATUS: Record<Outcome, number> = {
  deleted: 200,
  signed_out: 401,
  failed: 500,
};
