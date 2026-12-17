import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Signing up for a portfolio, against a client that answers the way the real
 * one does.
 *
 * The two things worth pinning are both about where an account comes from:
 * that a self-made account can never land in the ledger's own address space,
 * and that it is opened by the sign-up function and never by Auth's public
 * sign-up -- which the project must keep off, because with it on, anybody
 * calling Auth directly chooses their own address.
 */
const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}));

const functions = vi.hoisted(() => ({ invoke: vi.fn() }));

/**
 * Just enough of PostgREST's builder: every call is recorded and returns the
 * builder, and the last call of each query answers with what the test set for
 * that table.
 */
const db = vi.hoisted(() => {
  const answers = new Map<string, unknown>();
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];

  const from = (table: string) => {
    const builder: Record<string, (...args: unknown[]) => unknown> = {};
    for (const method of ["select", "eq", "order"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      };
    }
    for (const method of ["maybeSingle", "returns"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return Promise.resolve(answers.get(table));
      };
    }
    return builder;
  };

  return { answers, calls, from: vi.fn(from) };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth, functions, from: db.from },
}));

import { customerEmail, SignInError } from "./customers";
import {
  deletePortfolioAccount,
  fetchMyPortfolio,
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
  auth.signOut.mockReset();
  functions.invoke.mockReset();
  db.answers.clear();
  db.calls.length = 0;
  db.from.mockClear();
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
  const LEDGER = "923217759959@customers.almadinajeweller.com";
  const OWN = `923217759959@${PORTFOLIO_EMAIL_DOMAIN}`;
  const WRONG = { error: { message: "Invalid login credentials" } };

  it("tries the shop's ledger sign-in first", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });

    await signInPortfolio("+923217759959", "482913");

    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: LEDGER, password: "482913" });
  });

  it("falls back to the portfolio's own address", async () => {
    auth.signInWithPassword.mockResolvedValueOnce(WRONG).mockResolvedValueOnce({ error: null });

    await signInPortfolio("0321 7759959", "482913");

    expect(auth.signInWithPassword).toHaveBeenNthCalledWith(2, { email: OWN, password: "482913" });
  });

  it("stops at a rate limit rather than spending a second attempt", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Too many requests" } });

    await expect(signInPortfolio("03217759959", "482913")).rejects.toThrow(/koshishein/);
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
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

describe("fetchMyPortfolio", () => {
  it("is null for somebody with no portfolio, and creates none", async () => {
    db.answers.set("gold_portfolios", { data: null, error: null });

    await expect(fetchMyPortfolio()).resolves.toBeNull();
    expect(db.from).not.toHaveBeenCalledWith("gold_portfolio_transactions");
    expect(functions.invoke).not.toHaveBeenCalled();
  });

  it("reads the entries of that portfolio, oldest first", async () => {
    const entry = { id: "e1", kind: "purchase", happened_on: "2026-12-01" };
    db.answers.set("gold_portfolios", { data: { id: "p1", preferred_unit: "g" }, error: null });
    db.answers.set("gold_portfolio_transactions", { data: [entry], error: null });

    await expect(fetchMyPortfolio()).resolves.toEqual({
      id: "p1",
      preferredUnit: "g",
      entries: [entry],
    });

    const asked = db.calls.filter((c) => c.table === "gold_portfolio_transactions");
    expect(asked).toContainEqual({
      table: "gold_portfolio_transactions",
      method: "eq",
      args: ["portfolio_id", "p1"],
    });
    expect(asked.filter((c) => c.method === "order").map((c) => c.args)).toEqual([
      ["happened_on", { ascending: true }],
      ["created_at", { ascending: true }],
    ]);
  });

  it("says it could not reach the shop rather than showing an empty book", async () => {
    db.answers.set("gold_portfolios", { data: null, error: { message: "Failed to fetch" } });
    await expect(fetchMyPortfolio()).rejects.toThrow(/nahi pohanch/);

    db.answers.set("gold_portfolios", { data: { id: "p1", preferred_unit: "tola" }, error: null });
    db.answers.set("gold_portfolio_transactions", { data: null, error: { message: "timeout" } });
    await expect(fetchMyPortfolio()).rejects.toThrow(/nahi pohanch/);
  });
});

describe("deletePortfolioAccount", () => {
  it("asks the function, and names nobody", async () => {
    functions.invoke.mockResolvedValue({
      data: { code: "deleted", scope: "account" },
      error: null,
    });

    await deletePortfolioAccount();

    expect(functions.invoke).toHaveBeenCalledWith("portfolio-delete", { body: {} });
  });

  it("drops the session on this phone when the sign-in itself is gone", async () => {
    functions.invoke.mockResolvedValue({
      data: { code: "deleted", scope: "account" },
      error: null,
    });

    await expect(deletePortfolioAccount()).resolves.toBe("account");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("keeps a ledger customer signed in when only the portfolio went", async () => {
    functions.invoke.mockResolvedValue({
      data: { code: "deleted", scope: "portfolio" },
      error: null,
    });

    await expect(deletePortfolioAccount()).resolves.toBe("portfolio");
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("asks for a fresh sign-in when the session had expired", async () => {
    functions.invoke.mockResolvedValue(refused("signed_out"));

    await expect(deletePortfolioAccount()).rejects.toThrow(/sign in/);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("says it failed, and signs nobody out, when the function did", async () => {
    functions.invoke.mockResolvedValue(refused("failed"));

    await expect(deletePortfolioAccount()).rejects.toBeInstanceOf(SignInError);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
