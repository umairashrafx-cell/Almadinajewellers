import { describe, expect, it } from "vitest";

import { EMAIL_DOMAIN } from "../portfolio-signup/rules.ts";
import { bearer, PORTFOLIO_DOMAIN, scopeFor } from "./rules.ts";

/**
 * The one decision in account deletion that could do real harm: whether a
 * sign-in goes, or only the portfolio. A sign-in removed by mistake is a ledger
 * customer locked out of the shop's book.
 */

describe("the address space", () => {
  it("is the one sign-up creates accounts in", () => {
    expect(PORTFOLIO_DOMAIN).toBe(EMAIL_DOMAIN);
  });
});

describe("scopeFor", () => {
  const self = `923217759959@${PORTFOLIO_DOMAIN}`;

  it("removes the sign-in of somebody who signed up for the portfolio alone", () => {
    expect(scopeFor({ email: self, hasLedger: false, isAdmin: false })).toBe("account");
  });

  it("reads the address without minding case or spaces", () => {
    expect(scopeFor({ email: ` ${self.toUpperCase()} `, hasLedger: false, isAdmin: false })).toBe(
      "account",
    );
  });

  it("never removes a ledger customer's sign-in", () => {
    expect(
      scopeFor({
        email: "923217759959@customers.almadinajeweller.com",
        hasLedger: true,
        isAdmin: false,
      }),
    ).toBe("portfolio");
  });

  it("keeps the sign-in when a ledger row points at it, whatever the address", () => {
    expect(scopeFor({ email: self, hasLedger: true, isAdmin: false })).toBe("portfolio");
  });

  it("never removes an administrator's sign-in", () => {
    expect(scopeFor({ email: self, hasLedger: false, isAdmin: true })).toBe("portfolio");
    expect(scopeFor({ email: "owner@example.com", hasLedger: false, isAdmin: true })).toBe(
      "portfolio",
    );
  });

  it("keeps any sign-in outside the portfolio's space", () => {
    for (const email of [
      "someone@example.com",
      `x@not${PORTFOLIO_DOMAIN}`,
      `${PORTFOLIO_DOMAIN}@example.com`,
      null,
      undefined,
      "",
    ]) {
      expect(scopeFor({ email, hasLedger: false, isAdmin: false })).toBe("portfolio");
    }
  });
});

describe("bearer", () => {
  it("takes the token out of the header", () => {
    expect(bearer("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(bearer("bearer abc")).toBe("abc");
  });

  it("gives null when there is no token", () => {
    for (const header of [null, "", "Bearer", "Bearer ", "Basic abc", "abc"]) {
      expect(bearer(header)).toBeNull();
    }
  });
});
