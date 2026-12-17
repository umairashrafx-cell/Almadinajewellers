import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { customerEmail } from "@/lib/customers";
import { PORTFOLIO_EMAIL_DOMAIN, portfolioEmail } from "@/lib/portfolio-account";

import { alreadyRegistered, clientAddress, EMAIL_DOMAIN, readSignup } from "./rules.ts";

/**
 * The sign-up's decisions, checked without Deno.
 *
 * The first block is the one that matters most. This function holds the key
 * that can create any account at all, so the only thing standing between a
 * stranger and the ledger's address space is that the address below is built
 * here, from a domain fixed here, and never taken from the request.
 */

describe("the address space", () => {
  it("is the one the app signs in with", () => {
    expect(EMAIL_DOMAIN).toBe(PORTFOLIO_EMAIL_DOMAIN);
  });

  it("is never the ledger's, for any number", () => {
    for (const phone of ["923217759959", "92546502244", "923001234567"]) {
      const signup = readSignup({ phone, pin: "482913" });
      expect(signup?.email).toBe(portfolioEmail(phone));
      expect(signup?.email).not.toBe(customerEmail(phone));
    }
  });

  it("ignores an email in the request, rather than using it", () => {
    const signup = readSignup({
      phone: "923217759959",
      pin: "482913",
      email: "923217759959@customers.almadinajeweller.com",
    });

    expect(signup?.email).toBe(`923217759959@${EMAIL_DOMAIN}`);
  });
});

describe("readSignup", () => {
  it("takes a normalised number and a six-digit PIN", () => {
    expect(readSignup({ phone: " 923217759959 ", pin: "000123" })).toEqual({
      email: `923217759959@${EMAIL_DOMAIN}`,
      pin: "000123",
    });
  });

  it("refuses anything the app would not have sent", () => {
    const refused: unknown[] = [
      null,
      "923217759959",
      {},
      { phone: "923217759959" },
      { phone: "03217759959", pin: "482913" },
      { phone: "923217759959", pin: "4829" },
      { phone: "923217759959", pin: "48291a" },
      { phone: "923217759959", pin: 482913 },
      { phone: "92321775995912345", pin: "482913" },
      { phone: "923217759959@customers", pin: "482913" },
    ];

    for (const body of refused) expect(readSignup(body)).toBeNull();
  });
});

describe("clientAddress", () => {
  it("takes the first address of the chain", () => {
    expect(clientAddress("39.45.1.2, 10.0.0.1")).toBe("39.45.1.2");
    expect(clientAddress("2400:adc1::1")).toBe("2400:adc1::1");
  });

  it("gives null for anything that is not an address", () => {
    for (const header of [
      null,
      "",
      " , 1.2.3.4",
      "unknown",
      "1.2.3.4; drop table",
      "x".repeat(60),
    ]) {
      expect(clientAddress(header)).toBeNull();
    }
  });
});

describe("alreadyRegistered", () => {
  it("reads the code current Auth sends", () => {
    expect(alreadyRegistered({ code: "email_exists", message: "whatever" })).toBe(true);
  });

  it("reads the message older Auth sends", () => {
    expect(
      alreadyRegistered({ message: "A user with this email address has already been registered" }),
    ).toBe(true);
  });

  it("does not call every failure a duplicate", () => {
    expect(alreadyRegistered(null)).toBe(false);
    expect(alreadyRegistered({ code: "weak_password", message: "Password is too weak" })).toBe(
      false,
    );
    expect(alreadyRegistered({ message: "Database error creating new user" })).toBe(false);
  });
});
