import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { SERVICES, SERVICE_PATHS } from "@/lib/services";
import { SERVICE_ICONS } from "@/components/layout/service-icons";
import { SITE_STRINGS } from "@/lib/strings/site";

/**
 * The Services menu is built from this list, the /services page draws its
 * cards from it, and the footer lists the same pages. The three cannot be
 * checked by eye once they are apart, so what is checked here is that every
 * service in the list is a page that exists, is reachable from the sitemap,
 * and has a name in both languages for the header to print.
 */
describe("services", () => {
  it("names a route file that exists for every service", () => {
    for (const path of SERVICE_PATHS) {
      const file = `src/routes${path}.tsx`;
      expect(() => readFileSync(file, "utf8"), file).not.toThrow();
      /* The route must declare the same path, or the file is a page that
         happens to be named like one and is served somewhere else. */
      expect(readFileSync(file, "utf8"), file).toContain(`createFileRoute("${path}")`);
    }
  });

  it("has every service in the sitemap", () => {
    const sitemap = readFileSync("src/routes/sitemap[.]xml.ts", "utf8");
    for (const path of ["/services", ...SERVICE_PATHS]) {
      expect(sitemap, path).toContain(`path: "${path}"`);
    }
  });

  it("has an English and an Urdu name for every service", () => {
    for (const service of SERVICES) {
      const pair = SITE_STRINGS[service.label] as [string, string] | undefined;
      expect(pair, service.label).toBeDefined();
      const [english, urdu] = pair ?? ["", ""];
      expect(english.length, service.label).toBeGreaterThan(0);
      expect(urdu.length, service.label).toBeGreaterThan(0);
      /* An Urdu string that is still English is the way this goes wrong: the
         key gets added, the translation is left for later and ships. */
      expect(urdu, service.label).toMatch(/[؀-ۿ]/);
    }
  });

  it("gives every service an icon of its own", () => {
    /* There is one icon map, shared by the header menu and the page. A
       service missing from it falls through to the default, which is how the
       same service ends up wearing two different icons in two places. */
    for (const path of SERVICE_PATHS) {
      expect(SERVICE_ICONS[path], path).toBeDefined();
    }
  });

  it("lists each service once, with a title and a blurb", () => {
    expect(new Set(SERVICE_PATHS).size).toBe(SERVICE_PATHS.length);
    for (const service of SERVICES) {
      expect(service.title.length, service.path).toBeGreaterThan(0);
      expect(service.blurb.length, service.path).toBeGreaterThan(40);
    }
  });
});
