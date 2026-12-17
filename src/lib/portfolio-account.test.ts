import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Signing up for a portfolio, against an Auth client that answers the way the
 * real one does.
 *
 * The two things worth pinning here are both about addresses and silence: that
 * a self-made account can never land in the ledger's own address space, and
 * that a sign-up which did not actually sign anybody in is reported as a
 * failure rather than waved through. The second one is not hypothetical -- it
 * is what Auth returns when a project asks for email confirmation, and these
 * addresses have no mailbox to confirm from.
 */
const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));

import { customerEmail, SignInError } from "./customers";
import {
  PORTFOLIO_EMAIL_DOMAIN,
  portfolioEmail,
  signInPortfolio,
  signUpPortfolio,
} from "./portfolio-account";

/** What Auth sends back when it really did open an account. */
const SIGNED_IN = {
  data: {
    user: { id: "11111111-1111-4111-8111-111111111111", identities: [{ id: "x" }] },
    session: { access_token: "jwt" },
  },
  error: null,
};

beforeEach(() => {
  auth.signUp.mockReset();
  auth.signInWithPassword.mockReset();
});

describe("the address space", () => {
  it("is not the ledger's, for any number at all", () => {
    for (const number of ["923217759959", "92546502244", "923001234567"]) {
      expect(portfolioEmail(number)).not.toBe(customerEmail(number));
    }
  });

  it("holds the number at the portfolio domain", () => {
    expect(portfolioEmail("923217759959")).toBe(`923217759959@${PORTFOLIO_EMAIL_DOMAIN}`);
  });
});

describe("signUpPortfolio", () => {
  it("normalises the number the same way the ledger does", async () => {
    auth.signUp.mockResolvedValue(SIGNED_IN);

    await signUpPortfolio("0321 7759959", "482913");

    expect(auth.signUp).toHaveBeenCalledWith({
      email: `923217759959@${PORTFOLIO_EMAIL_DOMAIN}`,
      password: "482913",
    });
  });

  it("refuses a number Auth would only reject, without spending a call on it", async () => {
    await expect(signUpPortfolio("hello", "482913")).rejects.toBeInstanceOf(SignInError);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("refuses a PIN that is not six digits, without spending a call on it", async () => {
    await expect(signUpPortfolio("03217759959", "4829")).rejects.toBeInstanceOf(SignInError);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("says the number is taken when Auth says so outright", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "User already registered" },
    });

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/pehle se hai/);
  });

  /*
   * Auth hides an existing account behind a user with no identities when the
   * project is configured to be discreet about it. Read as a success, that
   * answer signs nobody in and loses whatever the person types next.
   */
  it("says the number is taken when Auth is being discreet about it", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { id: "someone", identities: [] }, session: null },
      error: null,
    });

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/pehle se hai/);
  });

  it("calls a sign-up that did not sign anybody in a failure", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { id: "new", identities: [{ id: "x" }] }, session: null },
      error: null,
    });

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/sign-in nahi hua/);
  });

  it("passes the shop's own words on when Auth is rate limiting", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "For security purposes, you can only request this after 54 seconds." },
    });

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/koshishein/);
  });

  it("resolves when there is a session to show for it", async () => {
    auth.signUp.mockResolvedValue(SIGNED_IN);
    await expect(signUpPortfolio("03217759959", "482913")).resolves.toBeUndefined();
  });
});

describe("signInPortfolio", () => {
  it("signs in at the portfolio address", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });

    await signInPortfolio("+923217759959", "482913");

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: `923217759959@${PORTFOLIO_EMAIL_DOMAIN}`,
      password: "482913",
    });
  });

  /*
   * The ledger's rule, restated: a sign-in form that distinguishes "no such
   * number" from "wrong PIN" is a way of asking who else uses this.
   */
  it("says the same thing whether the number is unknown or the PIN is wrong", async () => {
    const said: string[] = [];

    for (const message of ["Invalid login credentials", "Email not confirmed"]) {
      auth.signInWithPassword.mockResolvedValue({ error: { message } });
      await signInPortfolio("03217759959", "482913").catch((e: Error) => said.push(e.message));
    }

    expect(said).toHaveLength(2);
    expect(new Set(said).size).toBe(1);
  });
});
