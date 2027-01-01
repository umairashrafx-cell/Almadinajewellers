/**
 * Central brand + contact configuration.
 * Non-technical edits (phone numbers, tagline, addresses) happen here.
 */

export const SITE = {
  name: "Al-Madina Jewellers",
  tagline: "Weighed Honestly, Made Beautifully",
  /** Canonical origin. Used for share URLs and WhatsApp prefills, which must be
   * identical on the server and the client, so window.location is never read. */
  origin: "https://www.almadinajeweller.com",
  whatsapp: "92546502244", // wa.me number, digits only
  whatsappDisplay: "+92 54 6502244",
  phones: ["+92 321 7759959", "+92 321 7744282"],
  founder: "Haji Ashraf Siddiqui",
  /** His own number, on his page only. The shop's are `phones`. */
  founderPhone: "+92 321 9404670",
  /** As printed at the head of a counter bill. */
  proprietor: "Haji Ashraf Siddiqui & Sons",
  /** The shop's mobile numbers in the local form customers dial. Printed on bills. */
  cellNumbers: ["0321-7759959", "0321-7744282"],
  address: "Sarafa Market, Mandi Bahauddin, Punjab, Pakistan",
  announcement: "Insured delivery, confirmed on WhatsApp",
  /** The branded 1200x630 card shown when a link is shared. */
  shareImage: "/og-image.jpg",
  founded: "1980",
  instagram: "https://www.instagram.com/almadina.jewellers",
  tiktok: "https://www.tiktok.com/@almadinaj",
  facebook: "https://www.facebook.com/madinajewellerz",
  /**
   * The shop's own Android app. Every link to it carries hide-in-app: inside
   * the app, a button offering to install the app is a dead end.
   */
  playStore: "https://play.google.com/store/apps/details?id=com.almadinajeweller.app",
};

/**
 * The founder's sons, and which of the shop's mobiles each one answers.
 *
 * The footer puts the name beside the number, and the name opens that person's
 * visiting card at /card/<slug>. The app shows the same two cards. Changing
 * anything here means changing the contact file and the picture in public/cards
 * as well.
 */
export const PEOPLE = [
  {
    slug: "bilal-ashraf",
    name: "Bilal Ashraf",
    nameUr: "بلال اشرف",
    phone: "+92 321 7759959",
  },
  {
    slug: "umair-ashraf",
    name: "Umair Ashraf",
    nameUr: "عمیر اشرف",
    phone: "+92 321 7744282",
  },
] as const;

export type Person = (typeof PEOPLE)[number];

/**
 * The shop's own Easypaisa merchant account, as printed on the card that sits
 * on the counter.
 *
 * Read by the scan-to-pay fallback on /pay/$token and by nothing else. The
 * automatic flow shares none of it: that request is signed inside the edge
 * function from secrets which must never appear in this file, or in any file
 * the browser can fetch.
 *
 * A till number is safe to publish — it is the shop's own address for
 * receiving money, in the same class as the phone number above it, and a
 * customer cannot take anything out with it. The owner checked this number
 * against the printed card on 6 November 2026. Anybody changing it has to do
 * the same, because a wrong digit does not fail: it quietly pays somebody
 * else, and the shop only finds out when a customer says they have paid and
 * nothing has arrived.
 */
export const EASYPAISA = {
  /** Merchant Till Number, in the form the customer types into the app. */
  till: "993114848",
  /**
   * The shop's own printed card, exactly as it is given out: the bytes are the
   * file the shop supplied, re-encoded by nothing. That is deliberate. It is a
   * payment instrument, a QR tolerates compression badly at its edges, and the
   * file had already been through one lossy pass before it arrived — a second
   * one buys nothing and risks a code that scans slowly or not at all. It is
   * why this is a .jpg beside a folder of .webp.
   *
   * Set to null if the card is ever withdrawn: the block then shows the till
   * number by itself rather than a broken picture, which is the honest
   * failure, since the number is the part that moves the money and the QR is
   * only a shortcut to typing it.
   */
  qr: "/images/easypaisa-qr.jpg" as string | null,
};

/**
 * Branches. Kept here rather than in a database table because this is the file
 * non-technical edits happen in, and a one-row table with no admin screen is
 * harder to update than a line of config. Add an object per new branch.
 */
export const STORES = [
  {
    name: "Sarafa Market",
    city: "Mandi Bahauddin",
    address: "Sarafa Market, Mandi Bahauddin, Punjab, Pakistan",
    phones: ["+92 321 7759959", "+92 321 7744282"],
    whatsapp: "92546502244",
    hours: "Saturday to Thursday, 11:00am – 8:00pm",
    /** Said outright wherever the hours are, so nobody makes a Friday trip. */
    closed: "Closed on Friday",
    /**
     * Google Maps place query. Was "Sarafa Bazar" while the address above said
     * "Sarafa Market" — the same place under two names, which is exactly the
     * inconsistency that weakens a local listing. Aligned on the address.
     */
    mapQuery: "Sarafa Market, Mandi Bahauddin, Punjab, Pakistan",
    /**
     * Google Business Profile place ID. Stable and language-independent, unlike
     * a name search, so links built from it always land on our own listing
     * rather than whatever Google matches for the text that day.
     */
    placeId: "ChIJxX07bsF9HzkR428mpQWvxm8",
    /**
     * The query the embedded map is built from. **It must name the business.**
     *
     * An address-only search — "Sarafa Market, Mandi Bahauddin" — resolved to a
     * neighbouring jeweller's listing, because Sarafa Bazar is a street of
     * jewellers and the address alone does not distinguish us from the shop
     * next door. Naming the business resolves to our own listing, which is what
     * puts our name, and our rating, on the pin.
     *
     * The city stays in the string deliberately: it is what keeps the result
     * correct for someone opening the page from Dubai or London rather than
     * from down the road.
     *
     * Also the fallback openPlaceUrl is built on, for the same reason: it is
     * the one string here that names the shop rather than the street.
     */
    mapEmbedQuery: "Al-Madina Jewellers, Sarafa Market, Mandi Bahauddin",
    /** Coordinates from the Business Profile, for the GeoCoordinates schema. */
    lat: 32.5855319,
    lng: 73.4924667,
  },
];

/**
 * Google Maps iframe source for a branch. No API key needed for this form.
 *
 * Pass a query that names the business, not a bare address — see mapEmbedQuery
 * for why. A named result carries the shop's own label and rating on the pin,
 * which plain coordinates cannot.
 *
 * hl=en pins the map's labels to English so the embed reads the same for every
 * visitor rather than following whatever locale their browser reports.
 */
export function mapEmbedUrl(query: string) {
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=17&hl=en&output=embed`;
}

/**
 * Opens turn-by-turn directions in the visitor's maps app. The place ID is the
 * authoritative destination when present; the text query stays as the label and
 * as the fallback for clients that ignore it.
 */
export function directionsUrl(query: string, placeId?: string) {
  const destination = `destination=${encodeURIComponent(query)}`;
  const place = placeId ? `&destination_place_id=${encodeURIComponent(placeId)}` : "";
  return `https://www.google.com/maps/dir/?api=1&${destination}${place}`;
}

/**
 * Canonical public identifier for a branch's Google Business Profile.
 *
 * **For structured data, not for links a person taps.** This form resolves
 * correctly in a browser, which is where a crawler reads it, but it is not
 * part of Google's documented Maps URLs scheme and the Google Maps app on
 * Android does not honour it: handed this link, the app drops the `place_id:`
 * prefix and searches for the bare ID as though it were a shop name, which
 * finds nothing at all. Anything tappable goes through openPlaceUrl.
 */
export function placeUrl(placeId: string) {
  return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
}

/**
 * Opens a branch's listing in the visitor's maps app — reviews, photographs,
 * hours and all.
 *
 * Google's documented `api=1` scheme, the same family as directionsUrl above,
 * and the only form the Android Maps app honours. `query_place_id` is the
 * authoritative part and `query` is the label beside it.
 *
 * Pass a query that **names the business**, never a bare address. The query is
 * all that is left if the place ID is ever ignored, and an address-only search
 * on this street lands on a neighbouring jeweller — mapEmbedQuery tells that
 * story in full. Named, the worst case is still the right shop.
 */
export function openPlaceUrl(query: string, placeId: string) {
  const q = `query=${encodeURIComponent(query)}`;
  const place = `query_place_id=${encodeURIComponent(placeId)}`;
  return `https://www.google.com/maps/search/?api=1&${q}&${place}`;
}

/** Opens the Google review box for a branch directly, already addressed to it. */
export function reviewUrl(placeId: string) {
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

/** Formats a PKR amount as "Rs. 1,250,000". */
export function formatPKR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-US")}`;
}

/** Formats a gram weight with 3 decimals, e.g. "18.420 g". */
export function formatGrams(grams: number) {
  return `${grams.toFixed(3)} g`;
}

/** Builds a wa.me link with a pre-filled message. */
export function whatsappLink(message: string) {
  return `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(message)}`;
}

/**
 * An absolute URL for anything the site serves.
 *
 * Share metadata and JSON-LD have to carry absolute URLs — a scraper reading
 * the markup has no page to resolve "/og-image.jpg" against. Bundled assets
 * arrive here as hashed root-relative paths and uploaded photographs as full
 * Supabase URLs, so both shapes are handled.
 */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE.origin}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** The default share card, absolute. */
export function shareImageUrl(): string {
  return absoluteUrl(SITE.shareImage);
}

/**
 * The best share image for a piece.
 *
 * Much of the catalogue still points at bundled placeholders — one stock
 * photograph standing in for many pieces — and previewing a bridal set with a
 * picture of earrings is worse than previewing it with the brand card. An
 * uploaded photograph always resolves to an absolute storage URL, so that is
 * the test. As real photography lands, product shares start using it on their
 * own, with no change here.
 */
export function productShareImage(imageUrl: string): string {
  return /^https?:\/\//i.test(imageUrl) ? imageUrl : shareImageUrl();
}

/** Canonical URL for a product page. */
export function productUrl(slug: string) {
  return `${SITE.origin}/products/${slug}`;
}

/**
 * The piece's identity in structured data.
 *
 * A product page carries its Product node and, once anyone has reviewed the
 * piece, a second one holding the rating. Structured data is merged on `@id`,
 * so without a shared one those read as two different products and the rating
 * lands on the one with no name, price or photograph — which is not the one the
 * reviews were collected for. Both nodes are built from this.
 */
export function productSchemaId(slug: string) {
  return `${productUrl(slug)}#product`;
}

/**
 * Pre-filled message about a piece that has sold.
 *
 * The enquiry for a sold piece is not "is this available" — the page has
 * already said no — but "have you got one like it", which is a question the
 * shop can say yes to: from stock, or made in the workshop to the same design.
 */
export function similarPieceLink(name: string, sku: string, url?: string) {
  const pageUrl = url ?? "";
  return whatsappLink(
    `Assalam-o-Alaikum, I saw that ${name} (SKU: ${sku}) has sold. Do you have something similar, or could one be made?${pageUrl ? ` - ${pageUrl}` : ""}`,
  );
}

/** Pre-filled product enquiry message. */
export function productEnquiryLink(name: string, sku: string, url?: string) {
  // Note: pass the page URL explicitly. Reading window here would break SSR hydration.
  const pageUrl = url ?? "";
  return whatsappLink(
    `Assalam-o-Alaikum, I'm interested in ${name} (SKU: ${sku})${pageUrl ? ` - ${pageUrl}` : ""}`,
  );
}
