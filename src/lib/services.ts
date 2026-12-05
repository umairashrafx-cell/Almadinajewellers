import type { SiteKey } from "@/lib/strings/site";

/**
 * The three things the shop does to a piece, as against the pieces it sells.
 *
 * One list, read by three places that would otherwise drift apart: the
 * Services menu in the header, the /services page the menu's own pill opens,
 * and the Information column of the footer. Add a service here and it appears
 * in all three; the alternative is three lists and a fourth service that is
 * only in two of them.
 *
 * `label` is a key rather than a word because the header is translated. The
 * title and blurb are English only, which is the rule the rest of these pages
 * follow -- see EnglishMain: a page the shop has not had translated is an
 * English island rather than a half-Urdu one.
 */
export type Service = {
  /** The route it opens. Checked against the real routes by the test. */
  path: string;
  /** Its name in the header and the footer, in both languages. */
  label: SiteKey;
  /** Its name on the /services page, where there is room for a full one. */
  title: string;
  /** One line on the card, saying what the shop actually does. */
  blurb: string;
};

export const SERVICES: readonly Service[] = [
  {
    path: "/sell-your-gold",
    label: "nav.sellGold",
    title: "Sell your gold",
    blurb:
      "Bring old gold to the counter. It is weighed and tested in front of you, and the price is worked out from the day's published rate before you agree to anything.",
  },
  {
    path: "/custom-order",
    label: "nav.customOrder",
    title: "Custom order",
    blurb:
      "A piece made to your design, or copied from a photograph. The weight, the karat and the making charge are agreed in writing before work begins.",
  },
  {
    path: "/repair",
    label: "nav.repair",
    title: "Repair & restoration",
    blurb:
      "Soldering, resizing, re-stringing, re-setting a loose stone and polishing. The piece is examined at the counter and quoted before anything is touched.",
  },
] as const;

/** The paths, for the sitemap and for the test that keeps the two in step. */
export const SERVICE_PATHS = SERVICES.map((s) => s.path);
