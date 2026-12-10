import { Link } from "@tanstack/react-router";

import logoOnDark from "@/assets/brand/logo-horizontal-on-dark.svg";
import automa8Wordmark from "@/assets/brand/automa8-wordmark.svg";
import adminIcon from "@/assets/icons/admin.png";
import { GooglePlayIcon } from "@/components/ui/GooglePlayIcon";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { SITE, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { categoryLabel } from "@/lib/strings/page-copy";
import { useT, type SiteKey } from "@/lib/strings/site";

/**
 * Footer navigation. Every entry resolves to a real page that answers it —
 * hallmarking, buy-back and delivery each have their own page rather than a
 * section of another one.
 */
const COLUMNS: { title: string; key: SiteKey; links: { label: string; to: string }[] }[] = [
  {
    title: "Collections",
    key: "footer.collections",
    links: [
      { label: "Bridal Sets", to: "/collections/bridal-sets" },
      { label: "Gold Bangles", to: "/collections/gold-bangles" },
      { label: "Rings", to: "/collections/rings" },
      { label: "Earrings", to: "/collections/earrings" },
      { label: "Lockets & Chains", to: "/collections/lockets-chains" },
      { label: "Silver Essentials", to: "/collections/silver-essentials" },
    ],
  },
  {
    title: "Information",
    key: "footer.information",
    links: [
      /*
       * First in this column, because it is the one link here a returning
       * customer comes looking for rather than reads once. The page is
       * noindex and the account itself is opened at the counter, so the
       * footer is where somebody who has one finds their way back to it.
       */
      { label: "My Account", to: "/account" },
      { label: "Our Story", to: "/our-story" },
      { label: "Our Founder", to: "/our-story/founder" },
      { label: "Gold Rate", to: "/gold-rate-in-mandi-bahauddin-today" },
      { label: "Services", to: "/services" },
      { label: "Sell Your Gold", to: "/sell-your-gold" },
      { label: "Custom Order", to: "/custom-order" },
      { label: "Repair", to: "/repair" },
      { label: "Hallmarking & Purity", to: "/hallmarking" },
      { label: "Buy-Back & Exchange", to: "/buy-back-exchange" },
      { label: "Delivery & Payment", to: "/delivery-payment" },
      { label: "FAQ", to: "/faq" },
      { label: "Contact", to: "/contact" },
      { label: "Privacy Policy", to: "/privacy-policy" },
    ],
  },
];

/** The Information column's links, in Urdu. Collections use categoryLabel. */
const INFO_KEYS: Record<string, SiteKey> = {
  "My Account": "footer.myAccount",
  "Our Story": "footer.ourStory",
  "Our Founder": "footer.founder",
  "Gold Rate": "footer.goldRate",
  Services: "nav.services",
  "Sell Your Gold": "footer.sell",
  "Custom Order": "footer.customOrder",
  Repair: "nav.repair",
  "Hallmarking & Purity": "footer.hallmarking",
  "Buy-Back & Exchange": "footer.buyBack",
  "Delivery & Payment": "footer.delivery",
  FAQ: "footer.faq",
  Contact: "footer.contact",
  "Privacy Policy": "footer.privacy",
};

/**
 * A footer link, sized for whatever is pointing at it.
 *
 * `inline-flex items-center` so the row has a height to set; `min-h-11` only
 * where the pointer is coarse, which is the honest test for "a finger is
 * doing this" and leaves the desktop footer exactly as it was.
 */
const FOOTER_LINK =
  "inline-flex items-center transition-colors hover:text-gold pointer-coarse:min-h-11 pointer-coarse:min-w-11";

/** Deep forest footer with four columns, over a photographic ground. */
/**
 * Footer column labels are labels, not headings.
 *
 * They were four h3s, which put COLLECTIONS / INFORMATION / VISIT US / CONNECT
 * at the end of every document outline on the site — so a screen-reader user
 * moving by heading, on any page, finished in site furniture, and the outline
 * Google reads ended there too.
 *
 * Dropping them to <p> takes them out of the outline without taking anything
 * away from a reader: each list and the address now point at their own label
 * with aria-labelledby, so the grouping is announced when you reach it. That is
 * stronger than the h3s were, which named nothing in particular.
 */
function columnId(title: string) {
  return `footer-${title.toLowerCase().replace(/\s+/g, "-")}`;
}

export function Footer() {
  const t = useT();
  const linkLabel = (label: string) => {
    const key = INFO_KEYS[label];
    return key ? t(key) : categoryLabel(label, t.lang);
  };
  return (
    <footer className="relative isolate overflow-hidden bg-primary-deep text-champagne">
      {/*
        The photograph is held back rather than shown at full strength. It is a
        bright, cream-lit picture and every word here is light on dark, so the
        two are working against each other.

        26% is measured, not guessed: rasterising the real composite — image,
        opacity and gradient — and sampling under each piece of text puts the
        weakest element at 5.7:1 against the brightest pixel behind it. The
        photograph stays legible as a photograph, and nothing in the footer
        drops under AA. Raising it costs contrast quickly: 35% leaves only
        5.1:1, which is too little room for a background.
      */}
      {/*
        Served from /public rather than imported. An imported image is listed
        in the build manifest, and the framework preloads it at the top of every
        page — so this photograph at the very bottom was one of the first things
        downloaded, competing with the hero. From /public it loads lazily, only
        as the footer comes near the screen.
      */}
      <img
        src="/images/footer-texture.webp"
        alt=""
        aria-hidden="true"
        width={1600}
        height={1066}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-[0.26]"
      />
      {/*
        Deepest at the top edge, so the footer still separates cleanly from
        whatever section ends above it rather than starting mid-photograph.
      */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(to bottom, var(--primary-deep) 0%, oklch(0.16 0.035 160 / 0.55) 30%, oklch(0.16 0.035 160 / 0.45) 100%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        {/*
          The mark, once, at the head of the footer.

          The header carries it at the top of every page and the bottom bar
          already gives the year and the tagline; what was missing was the
          shop's own face at the foot, where a visitor who has read to the end
          is deciding whether to trust it. Linked home, since a logo that does
          nothing when clicked is a small broken promise.
        */}
        <Link
          to="/"
          className="mb-14 inline-block transition-opacity hover:opacity-90"
          aria-label={`${SITE.name} home`}
        >
          <img
            src={logoOnDark}
            alt=""
            width={1120}
            height={300}
            loading="lazy"
            decoding="async"
            className="h-16 w-auto sm:h-20"
          />
        </Link>

        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p
                id={columnId(col.title)}
                className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold"
              >
                {t(col.key)}
              </p>
              {/*
                On a touch device each row is a real 44px tall, and the gap
                between rows closes to pay for it — the rows are tall enough
                to separate themselves. A hit area reaching past the ink would
                not do here: these sit twelve pixels apart, so a 44px box
                around each would overlap its neighbours by fifteen and the
                bottom of "Rings" would open Earrings.

                Left alone where a mouse is pointing. Eleven links at 44px is
                three hundred pixels of extra footer on every page, which buys
                a cursor nothing.
              */}
              <ul
                aria-labelledby={columnId(col.title)}
                className="mt-6 space-y-3 text-sm text-champagne/75 pointer-coarse:space-y-0"
              >
                {col.links.map((l) => (
                  <li key={l.label}>
                    {/* Anchor links need a plain <a>; Link would not scroll to the hash. */}
                    {l.to.includes("#") ? (
                      <a href={l.to} className={FOOTER_LINK}>
                        {linkLabel(l.label)}
                      </a>
                    ) : (
                      <Link to={l.to} className={FOOTER_LINK}>
                        {linkLabel(l.label)}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <p
              id="footer-visit"
              className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold"
            >
              {t("footer.visit")}
            </p>
            <address
              aria-labelledby="footer-visit"
              className="mt-6 space-y-2 text-sm not-italic text-champagne/75"
            >
              <p>{t("shop.address")}</p>
              <p className="nums">{t("footer.hours")}</p>
              <p>{t("footer.closed")}</p>
              {SITE.phones.map((phone) => (
                <p key={phone}>
                  <a
                    // Strip spaces: a dialler will not parse "+92 321 7759959".
                    href={`tel:${phone.replace(/\s/g, "")}`}
                    className={cn(FOOTER_LINK, "nums")}
                  >
                    <bdi>{phone}</bdi>
                  </a>
                </p>
              ))}
            </address>
          </div>

          <div>
            <p
              id="footer-connect"
              className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold"
            >
              {t("footer.connect")}
            </p>
            <ul
              aria-labelledby="footer-connect"
              className="mt-6 space-y-3 text-sm text-champagne/75 pointer-coarse:space-y-0"
            >
              <li>
                <a
                  href={whatsappLink(
                    t("wa.knowMore", { shop: t.lang === "ur" ? t("shop.name") : SITE.name }),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-2.5 transition-colors hover:text-gold pointer-coarse:min-h-11"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold/15 text-gold transition-colors group-hover:bg-gold group-hover:text-primary">
                    <WhatsAppIcon className="h-4 w-4" />
                  </span>
                  <bdi className="nums">{SITE.whatsappDisplay}</bdi>
                </a>
              </li>
              <li>
                <a
                  href={SITE.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(FOOTER_LINK, "nums")}
                >
                  Tiktok
                </a>
              </li>
              <li>
                <a
                  href={SITE.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(FOOTER_LINK, "nums")}
                >
                  Instagram
                </a>
              </li>
              <li>
                <a
                  href={SITE.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(FOOTER_LINK, "nums")}
                >
                  Facebook
                </a>
              </li>
            </ul>

            {/*
              The app, for the customer who comes back for the rate rather than
              for a piece. Styled as this footer's own button rather than with
              Google's badge artwork, which is fixed artwork they ask not be
              redrawn; the words say plainly where it goes.
            */}
            <a
              href={SITE.playStore}
              target="_blank"
              rel="noopener noreferrer"
              className="hide-in-app group mt-6 inline-flex items-center gap-3 rounded-action border border-gold/45 bg-gold/10 px-4 py-2.5 transition-colors hover:border-gold hover:bg-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <GooglePlayIcon className="h-6 w-6 shrink-0 text-gold transition-colors group-hover:text-primary" />
              <span className="leading-tight">
                <span className="block text-[10px] uppercase tracking-[0.2em] text-champagne/70 transition-colors group-hover:text-primary/80">
                  {t("footer.getItOn")}
                </span>
                <span className="block text-sm font-semibold text-champagne transition-colors group-hover:text-primary">
                  Google Play
                </span>
              </span>
            </a>

            <p className="mt-6 text-xs leading-relaxed text-champagne/60">{t("footer.promise")}</p>
          </div>
        </div>

        <div className="hairline mt-16" />

        <div className="mt-8 flex flex-col gap-4 text-xs text-champagne/60 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {/*
              The way in for the shop, so nobody has to remember the address.

              rel="nofollow" because this is the one link on the site pointing
              somewhere no search engine should go. robots.txt already refuses
              the crawl and the page carries noindex, but a followed link is
              still an invitation to record the URL, and there is nothing to
              gain by extending it. It hides nothing: the panel is guarded by
              the sign-in and by row-level security underneath it, not by the
              address being hard to guess.

              hide-in-app: not shown inside the Android app, which has no login
              anywhere for customers. Staff reach the panel from a browser.
            */}
            <Link
              to="/admin"
              rel="nofollow"
              aria-label="Admin"
              title="Admin"
              className="hide-in-app inline-grid h-11 w-11 place-items-center rounded-full transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {/*
                The icon is a mask, not an image, so it takes the text colour
                around it and turns gold on hover with the other links. As a
                picture its black lines would vanish into the footer.
              */}
              <span
                aria-hidden="true"
                className="block h-5 w-5 bg-current"
                style={{
                  WebkitMaskImage: `url(${adminIcon})`,
                  maskImage: `url(${adminIcon})`,
                  WebkitMaskSize: "contain",
                  maskSize: "contain",
                  WebkitMaskRepeat: "no-repeat",
                  maskRepeat: "no-repeat",
                  WebkitMaskPosition: "center",
                  maskPosition: "center",
                }}
              />
            </Link>
            <p className="nums">
              © {new Date().getFullYear()} {SITE.name}
            </p>
          </div>

          <p className="font-display text-base tracking-wide text-gold sm:order-2">
            {t("shop.tagline")}
          </p>

          {/* Build credit, kept quiet and last in the reading order. */}
          <p className="flex items-center gap-2 sm:order-3">
            {t("footer.builtBy")}
            {/*
              Automa8's own wordmark, from its v1.0 brand kit: the version drawn
              for dark grounds. 24px tall draws it 124px wide, just over the
              kit's 120px minimum, and it carries no fade or effect because the
              kit rules those out.
            */}
            <a
              href="https://www.automa8.co"
              target="_blank"
              rel="noopener noreferrer"
              className="tap-44 inline-flex rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <img
                src={automa8Wordmark}
                alt="Automa8"
                width={4200}
                height={812}
                loading="lazy"
                decoding="async"
                className="h-6 w-auto"
              />
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
