import { beforeEach, describe, expect, test, vi } from "vitest";

import { PEOPLE } from "@/lib/site";

/**
 * A saved contact outlives the screen it came from, so the number that is
 * handed to the phone is checked here. The mock is a Proxy that throws on any
 * read it does not implement, `then` included, the way the real plugin does.
 */
let native = true;
let refuse = false;
const opened: unknown[] = [];

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native },
  registerPlugin: (name: string) =>
    new Proxy(
      {
        open: async (contact: unknown) => {
          if (refuse) throw new Error("No contacts app on this phone");
          opened.push(contact);
        },
      },
      {
        get(target, prop, receiver) {
          if (prop in target) return Reflect.get(target, prop, receiver);
          throw new Error(`"${name}.${String(prop)}()" is not implemented on android`);
        },
      },
    ),
}));

const { saveContact } = await import("./contacts");

describe("saving a visiting card to Contacts", () => {
  beforeEach(() => {
    native = true;
    refuse = false;
    opened.length = 0;
  });

  test.each(PEOPLE)("fills the form in for $name", async (person) => {
    await saveContact(person);
    expect(opened).toEqual([
      {
        name: person.name,
        phone: person.phone.replaceAll(" ", ""),
        company: "Al-Madina Jewellers",
        address: "Sarafa Market, Mandi Bahauddin, Punjab, Pakistan",
      },
    ]);
  });

  test("says so when the phone has nothing to open", async () => {
    refuse = true;
    await expect(saveContact(PEOPLE[0])).rejects.toThrow("No contacts app");
  });

  test("is the website's contact file in a browser", async () => {
    native = false;
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    await saveContact(PEOPLE[1]);
    expect(open.mock.calls[0]?.[0]).toBe("https://www.almadinajeweller.com/cards/umair-ashraf.vcf");
    expect(opened).toEqual([]);
    vi.unstubAllGlobals();
  });
});
