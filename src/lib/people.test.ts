import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PEOPLE, SITE } from "./site";

/**
 * A name beside the wrong number sends a customer to the wrong brother, and a
 * saved contact keeps the mistake. The number is written in three places, so
 * they are held together here.
 */
describe("the people who answer the shop's mobiles", () => {
  it("covers the shop's numbers, in order", () => {
    expect(PEOPLE.map((person) => person.phone)).toEqual(SITE.phones);
  });

  it.each(PEOPLE)("has a contact file and a picture for $name", (person) => {
    const contact = readFileSync(`public/cards/${person.slug}.vcf`, "utf8").split("\r\n");
    expect(contact).toContain(`FN:${person.name}`);
    expect(contact).toContain(`TEL;TYPE=CELL:${person.phone.replace(/\s/g, "")}`);
    expect(contact).toContain(`URL:${SITE.origin}/card/${person.slug}`);
    expect(existsSync(`public/cards/${person.slug}.jpg`)).toBe(true);
  });
});
