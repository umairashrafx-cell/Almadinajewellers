import { describe, expect, it, vi } from "vitest";

/*
 * The shop's own sign-in may read every customer, because the panel has to.
 * So these two queries must say whose book they want. Without that, the
 * account page opened in the shop's browser showed several customers' entries
 * added together under the name of the first.
 *
 * The stand-in below answers as the database does for an administrator: every
 * row, less whatever the query filtered out.
 */
const { rows } = vi.hoisted(() => ({
  rows: {
    customers: [
      { id: "c1", auth_user_id: "u1", name: "One" },
      { id: "c2", auth_user_id: "u2", name: "Two" },
    ],
    customer_transactions: [
      { id: "t1", customer_id: "c1" },
      { id: "t2", customer_id: "c2" },
      { id: "t3", customer_id: "c2" },
    ],
  } as Record<string, Record<string, unknown>[]>,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from(table: string) {
      let found = rows[table] ?? [];
      const query = {
        select: () => query,
        order: () => query,
        limit(count: number) {
          found = found.slice(0, count);
          return query;
        },
        eq(column: string, value: unknown) {
          found = found.filter((row) => row[column] === value);
          return query;
        },
        maybeSingle: () => Promise.resolve({ data: found[0] ?? null, error: null }),
        then: (done: (result: unknown) => unknown) =>
          Promise.resolve({ data: found, error: null }).then(done),
      };
      return query;
    },
  },
}));

const { fetchMyCustomer, fetchMyLedger } = await import("./customers");

describe("whose book is this", () => {
  it("gives a customer their own record, not the first in the table", async () => {
    expect((await fetchMyCustomer("u2"))?.id).toBe("c2");
  });

  it("gives an administrator no record at all, since they have no ledger", async () => {
    expect(await fetchMyCustomer("the-shop")).toBeNull();
  });

  it("reads one customer's entries even for a session that may read them all", async () => {
    expect((await fetchMyLedger("c2")).map((entry) => entry.id)).toEqual(["t2", "t3"]);
  });
});
