import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Signing up for a portfolio, against a client that answers the way the real
 * one does.
 *
 * The two things worth pinning are both about where an account comes from:
 * that a self-made account can never land in the ledger's own address space,
 * and that it is opened by the sign-up function and never by Auth's public
 * sign-up -- which is switched off on the project, because with it on, anybody
 * calling Auth directly chooses their own address.
 */
const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
}));

const functions = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth, functions } }));

import { customerEmail, SignInError } from "./customers";
import {
  PORTFOLIO_EMAIL_DOMAIN,
  portfolioEmail,
  signInPortfolio,
  signUpPortfolio,
} from "./portfolio-account";

/** What supabase-js gives back when the function answers with a non-2xx code. */
function refused(code: string) {
  return {
    data: null,
    error: Object.assign(new Error("Edge Function returned a non-2xx status code"), {
      context: new Response(JSON.stringify({ code }), { status: 409 }),
    }),
  };
}

const CREATED = { data: { code: "created" }, error: null };

beforeEach(() => {
  auth.signUp.mockReset();
  auth.signInWithPassword.mockReset();
  functions.invoke.mockReset();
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
  it("asks the function, with the number normalised the way the ledger does it", async () => {
    functions.invoke.mockResolvedValue(CREATED);
    auth.signInWithPassword.mockResolvedValue({ error: null });

    await signUpPortfolio("0321 7759959", "482913");

    expect(functions.invoke).toHaveBeenCalledWith("portfolio-signup", {
      body: { phone: "923217759959", pin: "482913" },
    });
  });

  it("never uses Auth's public sign-up", async () => {
    functions.invoke.mockResolvedValue(CREATED);
    auth.signInWithPassword.mockResolvedValue({ error: null });

    await signUpPortfolio("03217759959", "482913");

    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("signs in to the portfolio address afterwards, with the PIN just chosen", async () => {
    functions.invoke.mockResolvedValue(CREATED);
    auth.signInWithPassword.mockResolvedValue({ error: null });

    await expect(signUpPortfolio("03217759959", "482913")).resolves.toBeUndefined();

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: `923217759959@${PORTFOLIO_EMAIL_DOMAIN}`,
      password: "482913",
    });
  });

  it("refuses a number the function would only reject, without spending a call", async () => {
    await expect(signUpPortfolio("hello", "482913")).rejects.toBeInstanceOf(SignInError);
    expect(functions.invoke).not.toHaveBeenCalled();
  });

  it("refuses a PIN that is not six digits, without spending a call", async () => {
    await expect(signUpPortfolio("03217759959", "4829")).rejects.toBeInstanceOf(SignInError);
    expect(functions.invoke).not.toHaveBeenCalled();
  });

  it("says the number is taken, and does not try to sign in", async () => {
    functions.invoke.mockResolvedValue(refused("exists"));

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/pehle se hai/);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("says to wait when this address has asked too often", async () => {
    functions.invoke.mockResolvedValue(refused("throttled"));
    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/koshishein/);
  });

  it("says to wait when the hour's ceiling is reached", async () => {
    functions.invoke.mockResolvedValue(refused("busy"));
    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/bohat log/);
  });

  it("gives the plain failure when nothing readable came back", async () => {
    functions.invoke.mockResolvedValue({ data: null, error: new Error("Failed to fetch") });
    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/nahi ban saka/);
  });

  /*
   * The account exists by then. "Try again" would be answered with "this
   * number is taken", which is true and no help: the way on is to sign in.
   */
  it("sends them to sign in when the account was made but the sign-in failed", async () => {
    functions.invoke.mockResolvedValue(CREATED);
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Network error" } });

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/sign in karein/);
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
