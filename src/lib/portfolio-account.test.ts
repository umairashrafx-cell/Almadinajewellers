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
const rpc = vi.hoisted(() => vi.fn());

/**
 * Just enough of PostgREST's builder: every call is recorded and returns the
 * builder, and the last call of each query answers with what the test set for
 * that table.
 */
const db = vi.hoisted(() => {
  const answers = new Map<string, unknown>();
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  /* An answer that is a function is asked afresh for each query, so a test
   * can hand back one page after another. */
  const answer = (table: string) => {
    const set = answers.get(table);
    return typeof set === "function" ? (set as () => unknown)() : set;
  };

  const from = (table: string) => {
    const builder: Record<string, (...args: unknown[]) => unknown> = {};
    for (const method of ["select", "eq", "order", "update", "delete", "limit", "in", "range"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      };
    }
    /* A query awaited without a closing call -- update().eq().select(), or
     * delete().eq() -- answers the same way the closing calls do. */
    builder["then"] = (resolve: unknown, reject: unknown) =>
      Promise.resolve(answer(table)).then(
        resolve as (value: unknown) => unknown,
        reject as (reason: unknown) => unknown,
      );
    for (const method of ["maybeSingle", "returns", "insert"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return Promise.resolve(answer(table));
      };
    }
    return builder;
  };

  return { answers, calls, from: vi.fn(from) };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth, functions, from: db.from, rpc },
}));

import { customerEmail, SignInError } from "./customers";
import {
  addPortfolioEntry,
  BOARD_PAGE,
  deletePortfolioAccount,
  deletePortfolioEntry,
  fetchBoardHistory,
  fetchMyPortfolio,
  fetchMyPortfolioAudit,
  PORTFOLIO_EMAIL_DOMAIN,
  portfolioEmail,
  signInPortfolio,
  signUpPortfolio,
  updatePortfolioEntry,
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
  rpc.mockReset();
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
  const LEDGER = "923217759959@customers.almadinajeweller.com";
  const WRONG = { error: { message: "Invalid login credentials" } };

  /* Not a shop customer, or not with this PIN: the ledger does not open. */
  beforeEach(() => {
    auth.signInWithPassword.mockResolvedValueOnce(WRONG);
  });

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

    await expect(signUpPortfolio("03217759959", "482913")).resolves.toBe("created");

    expect(auth.signInWithPassword).toHaveBeenLastCalledWith({
      email: `923217759959@${PORTFOLIO_EMAIL_DOMAIN}`,
      password: "482913",
    });
  });

  it("refuses a number the function would only reject, without spending a call", async () => {
    await expect(signUpPortfolio("hello", "482913")).rejects.toBeInstanceOf(SignInError);
    expect(functions.invoke).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("refuses a PIN that is not six digits, without spending a call", async () => {
    await expect(signUpPortfolio("03217759959", "4829")).rejects.toBeInstanceOf(SignInError);
    expect(functions.invoke).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("says the number is taken, and does not try the portfolio sign-in", async () => {
    functions.invoke.mockResolvedValue(refused("exists"));

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/pehle se hai/);
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: LEDGER, password: "482913" });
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

  /*
   * A shop customer who pressed "create an account". Their number and PIN open
   * Mera hisaab, and that is where their gold belongs: no second account.
   */
  it("signs a shop customer in to Mera hisaab's account and makes no new one", async () => {
    auth.signInWithPassword.mockReset();
    auth.signInWithPassword.mockResolvedValue({ error: null });

    await expect(signUpPortfolio("0321 7759959", "482913")).resolves.toBe("ledger");

    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: LEDGER, password: "482913" });
    expect(functions.invoke).not.toHaveBeenCalled();
  });

  it("stops at a rate limit on the ledger, and makes nothing", async () => {
    auth.signInWithPassword.mockReset();
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Too many requests" } });

    await expect(signUpPortfolio("03217759959", "482913")).rejects.toThrow(/koshishein/);
    expect(functions.invoke).not.toHaveBeenCalled();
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

describe("addPortfolioEntry", () => {
  const ENTRY = {
    kind: "purchase" as const,
    happened_on: "2026-12-01",
    weight_g: 11.664,
    purity: "22K",
    rate_per_tola_pkr: 410000,
    amount_paid_pkr: 410000,
    making_charges_pkr: 15000,
    other_charges_pkr: 0,
    counterparty: null,
    notes: null,
  };
  const TABLE = "gold_portfolio_transactions";
  const inserted = () => db.calls.filter((c) => c.table === TABLE && c.method === "insert");

  it("files the row under the portfolio the dashboard loaded, with the form's own id", async () => {
    db.answers.set(TABLE, { error: null });
    await addPortfolioEntry("e1", ENTRY, "p1");

    expect(rpc).not.toHaveBeenCalled();
    expect(inserted().map((c) => c.args[0])).toEqual([{ id: "e1", portfolio_id: "p1", ...ENTRY }]);
  });

  it("opens the portfolio first when there is none yet", async () => {
    rpc.mockResolvedValue({ data: "p9", error: null });
    db.answers.set(TABLE, { error: null });
    await addPortfolioEntry("e1", ENTRY, null);

    expect(rpc).toHaveBeenCalledWith("portfolio_ensure");
    expect(inserted()[0]?.args[0]).toMatchObject({ portfolio_id: "p9" });
  });

  it("takes a duplicate of its own id as the entry having been saved", async () => {
    db.answers.set(TABLE, { error: { code: "23505", message: "duplicate key value" } });
    await expect(addPortfolioEntry("e1", ENTRY, "p1")).resolves.toBeUndefined();
  });

  it("says in words why the database refused a sale or a date", async () => {
    db.answers.set(TABLE, { error: { code: "P0001", message: "portfolio.oversell:22K:3.000" } });
    await expect(addPortfolioEntry("e1", ENTRY, "p1")).rejects.toThrow(/Itna sona/);

    db.answers.set(TABLE, { error: { code: "P0001", message: "portfolio.future_date" } });
    await expect(addPortfolioEntry("e1", ENTRY, "p1")).rejects.toThrow(/Aane wali tareekh/);
  });

  it("says it was not saved when the connection or the portfolio could not be had", async () => {
    db.answers.set(TABLE, { error: { code: "", message: "TypeError: Failed to fetch" } });
    await expect(addPortfolioEntry("e1", ENTRY, "p1")).rejects.toThrow(/Save nahi hua/);

    db.calls.length = 0;
    rpc.mockResolvedValue({ data: null, error: { message: "Failed to fetch" } });
    await expect(addPortfolioEntry("e1", ENTRY, null)).rejects.toThrow(/Save nahi hua/);
    expect(inserted()).toEqual([]);
  });
});

describe("updatePortfolioEntry", () => {
  const ENTRY = {
    kind: "purchase" as const,
    happened_on: "2026-12-01",
    weight_g: 10,
    purity: "22K",
    rate_per_tola_pkr: 358500,
    amount_paid_pkr: 307356,
    making_charges_pkr: 0,
    other_charges_pkr: 0,
    counterparty: null,
    notes: null,
  };
  const TABLE = "gold_portfolio_transactions";

  it("sends the whole entry to that one row, and asks which row it reached", async () => {
    db.answers.set(TABLE, { data: [{ id: "e1" }], error: null });
    await updatePortfolioEntry("e1", ENTRY);

    const mine = db.calls.filter((c) => c.table === TABLE);
    expect(mine.map((c) => c.method)).toEqual(["update", "eq", "select"]);
    expect(mine[0]?.args[0]).toEqual(ENTRY);
    expect(mine[1]?.args).toEqual(["id", "e1"]);
  });

  it("says the entry is gone when the update reached no row", async () => {
    db.answers.set(TABLE, { data: [], error: null });
    await expect(updatePortfolioEntry("e1", ENTRY)).rejects.toThrow(/ab maujood nahi/);
  });

  it("names the sale that a shrunken purchase would leave unpaid for", async () => {
    db.answers.set(TABLE, { data: null, error: { message: "portfolio.oversell:22K:2.000" } });
    await expect(updatePortfolioEntry("e1", ENTRY)).rejects.toThrow(/bech chuke hain/);

    await expect(updatePortfolioEntry("e1", { ...ENTRY, kind: "sale" })).rejects.toThrow(
      /Itna sona/,
    );
  });

  it("says it was not saved when the connection failed", async () => {
    db.answers.set(TABLE, { data: null, error: { message: "Failed to fetch" } });
    await expect(updatePortfolioEntry("e1", ENTRY)).rejects.toThrow(/Save nahi hua/);
  });
});

describe("deletePortfolioEntry", () => {
  const TABLE = "gold_portfolio_transactions";

  it("removes that one row, and takes a row already gone as removed", async () => {
    db.answers.set(TABLE, { error: null });
    await expect(deletePortfolioEntry("e1")).resolves.toBeUndefined();

    const mine = db.calls.filter((c) => c.table === TABLE);
    expect(mine.map((c) => [c.method, ...c.args])).toEqual([["delete"], ["eq", "id", "e1"]]);
  });

  it("refuses with words when a sale came out of the purchase", async () => {
    db.answers.set(TABLE, { error: { message: "portfolio.oversell:22K:5.000" } });
    await expect(deletePortfolioEntry("e1")).rejects.toThrow(/bech chuke hain/);

    db.answers.set(TABLE, { error: { message: "Failed to fetch" } });
    await expect(deletePortfolioEntry("e1")).rejects.toThrow(/Delete nahi hua/);
  });
});

describe("fetchMyPortfolioAudit", () => {
  it("reads the caller's changes newest first, without naming a portfolio", async () => {
    const rows = [{ id: 2, action: "delete" }];
    db.answers.set("gold_portfolio_audit", { data: rows, error: null });

    await expect(fetchMyPortfolioAudit()).resolves.toEqual(rows);
    const mine = db.calls.filter((c) => c.table === "gold_portfolio_audit");
    expect(mine.some((c) => c.method === "eq")).toBe(false);
    expect(mine.filter((c) => c.method === "order").map((c) => c.args)).toEqual([
      ["changed_at", { ascending: false }],
      ["id", { ascending: false }],
    ]);
  });

  it("says the shop could not be reached rather than showing an empty trail", async () => {
    db.answers.set("gold_portfolio_audit", { data: null, error: { message: "down" } });
    await expect(fetchMyPortfolioAudit()).rejects.toThrow(/nahi pohanch sake/);
  });
});

describe("fetchBoardHistory", () => {
  beforeEach(() => {
    db.calls.length = 0;
    db.answers.clear();
  });

  const row = (n: number) => ({
    rate_date: `2026-${String(8 + Math.floor(n / 90)).padStart(2, "0")}-${String((n % 28) + 1).padStart(2, "0")}`,
    karat: ["24K", "23.65K", "22K"][n % 3]!,
    rate_per_gram_pkr: 30000,
    rate_per_tola_pkr: 350000,
  });

  it("reads the board's own gold rows, a page at a time, until a short page", async () => {
    const pages = [
      Array.from({ length: BOARD_PAGE }, (_, i) => row(i)),
      Array.from({ length: 5 }, (_, i) => row(i)),
    ];
    db.answers.set("gold_rates", () => ({ data: pages.shift() ?? [], error: null }));

    const days = await fetchBoardHistory();

    const ranges = db.calls.filter((c) => c.method === "range").map((c) => c.args);
    expect(ranges).toEqual([
      [0, BOARD_PAGE - 1],
      [BOARD_PAGE, 2 * BOARD_PAGE - 1],
    ]);
    expect(db.calls.find((c) => c.method === "in")?.args).toEqual([
      "karat",
      ["24K", "23.65K", "22K"],
    ]);
    expect(days.length).toBeGreaterThan(0);
    expect(days.map((d) => d.date)).toEqual([...days.map((d) => d.date)].sort());
  });

  it("says the shop could not be reached when the read fails", async () => {
    db.answers.set("gold_rates", { data: null, error: { message: "fetch failed" } });
    await expect(fetchBoardHistory()).rejects.toThrow(/Internet/);
  });
});
