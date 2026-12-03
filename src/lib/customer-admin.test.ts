import { describe, expect, it } from "vitest";

import { customerWhatsAppLink, newPinMessage, welcomeMessage } from "@/lib/customer-admin";
import { normaliseCustomerPhone } from "@/lib/customers";

/**
 * The message the shop hands a new customer, and the link that addresses it.
 *
 * Invented name, number and PIN throughout. Nothing real belongs in this repo.
 */

const CUSTOMER = { name: "Ayesha Test", phone: "923001112233", pin: "445566" };

describe("welcomeMessage", () => {
  const text = welcomeMessage(CUSTOMER);

  it("greets the customer by name", () => {
    expect(text).toContain("Assalam o Alaikum Ayesha Test,");
  });

  it("carries the two things they need to sign in", () => {
    expect(text).toContain("+923001112233");
    expect(text).toContain("445566");
  });

  it("says where to sign in, in both places there are", () => {
    expect(text).toContain(
      "https://play.google.com/store/apps/details?id=com.almadinajeweller.app",
    );
    expect(text).toContain("https://www.almadinajeweller.com/account");
  });

  it("tells them the PIN is theirs to change and theirs to keep", () => {
    // The PIN is in the message, so the message has to say this.
    expect(text).toContain("PIN kisi ko na batayein");
    expect(text).toContain("PIN badlein");
  });

  it("uses WhatsApp's own markup, never doubled asterisks", () => {
    expect(text).not.toContain("**");
    expect(text.split("```").length - 1).toBe(2);
  });
});

describe("newPinMessage", () => {
  const text = newPinMessage({ ...CUSTOMER, pin: "778899" });

  it("gives the new PIN and says the old one is dead", () => {
    expect(text).toContain("778899");
    expect(text).toContain("Purana PIN ab kaam nahi karega");
  });

  it("does not repeat the welcome at somebody who already has an account", () => {
    expect(text).not.toContain("khul gaya hai");
    expect(text.length).toBeLessThan(welcomeMessage(CUSTOMER).length);
  });
});

describe("customerWhatsAppLink", () => {
  it("addresses the customer, not the shop", () => {
    const link = customerWhatsAppLink(CUSTOMER.phone, "Salaam");
    // 92546502244 is the shop's own number; a welcome sent there reaches nobody.
    expect(link).toBe("https://wa.me/923001112233?text=Salaam");
    expect(link).not.toContain("92546502244");
  });

  it("escapes a message rather than letting it break the URL", () => {
    const link = customerWhatsAppLink(CUSTOMER.phone, welcomeMessage(CUSTOMER));
    expect(link).not.toContain("\n");
    expect(link).not.toContain(" ");
    expect(decodeURIComponent(link.split("?text=")[1] ?? "")).toBe(welcomeMessage(CUSTOMER));
  });

  it("takes the number in the shape the ledger stores, which is what the panel holds", () => {
    const stored = normaliseCustomerPhone("0300 1112233");
    expect(stored).toBe("923001112233");
    expect(customerWhatsAppLink(stored as string, "x")).toContain("wa.me/923001112233");
  });
});
