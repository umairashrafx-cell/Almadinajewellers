import { Link } from "@tanstack/react-router";

import logoOnDark from "@/assets/brand/logo-horizontal-on-dark.svg";
import automa8Wordmark from "@/assets/brand/automa8-wordmark.svg";
import adminIcon from "@/assets/icons/admin.png";
import { GooglePlayIcon } from "@/components/ui/GooglePlayIcon";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { PEOPLE, SITE, whatsappLink } from "@/lib/site";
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
    title: "Services",
    key: "nav.services",
    links: [
      { label: "Gold Rate", to: "/gold-rate-in-mandi-bahauddin-today" },
      { label: "Zakat Calculator", to: "/zakat-calculator" },
      { label: "Services", to: "/services" },
      { label: "Sell Your Gold", to: "/sell-your-gold" },
      { label: "Buy-Back & Exchange", to: "/buy-back-exchange" },
      { label: "Custom Order", to: "/custom-order" },
      { label: "Repair", to: "/repair" },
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
      { label: "Our Founder", to: "/haji-ashraf-siddiqui" },
      { label: "Hallmarking & Purity", to: "/hallmarking" },
      { label: "Delivery & Payment", to: "/delivery-payment" },
      { label: "FAQ", to: "/faq" },
      { label: "Contact", to: "/contact" },
      { label: "Privacy Policy", to: "/privacy-policy" },
    ],
  },
];

/** The two service columns' links, in Urdu. Collections use categoryLabel. */
const INFO_KEYS: Record<string, SiteKey> = {
  "My Account": "footer.myAccount",
  "Our Story": "footer.ourStory",
  "Our Founder": "footer.founder",
  "Gold Rate": "footer.goldRate",
  "Zakat Calculator": "nav.zakat",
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

const COLUMN_LABEL = "text-[15px] font-semibold text-ivory";
const COLUMN_LIST = "mt-4 space-y-2.5 text-[15px] text-champagne/75 pointer-coarse:space-y-0";

/**
 * Footer column labels are labels, not headings: as h3s they closed every
 * document outline on the site with site furniture. Each list points at its own
 * label with aria-labelledby, so the grouping is announced when you reach it.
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
    <footer className="bg-primary-deep text-champagne">
      <div className="mx-auto max-w-7xl px-4 pb-8 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid gap-x-8 gap-y-12 lg:grid-cols-12">
          {/* The shop: its face, its address and its hours. */}
          <div className="lg:col-span-4">
            <Link
              to="/"
              className="inline-block transition-opacity hover:opacity-90"
              aria-label={`${SITE.name} home`}
            >
              <img
                src={logoOnDark}
                alt=""
                width={1120}
                height={300}
                loading="lazy"
                decoding="async"
                className="h-14 w-auto"
              />
            </Link>
            <p className="mt-5 font-display text-2xl font-medium leading-snug text-gold">
              {t("shop.tagline")}
            </p>
            <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-champagne/70">
              {t("footer.promise")}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:col-span-8">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <p id={columnId(col.title)} className={COLUMN_LABEL}>
                  {t(col.key)}
                </p>
                {/*
                  On a touch device each row is a real 44px tall, and the gap
                  between rows closes to pay for it. Left alone where a mouse is
                  pointing: the extra height would buy a cursor nothing.
                */}
                <ul aria-labelledby={columnId(col.title)} className={COLUMN_LIST}>
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <Link to={l.to} className={FOOTER_LINK}>
                        {linkLabel(l.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div>
              <p id="footer-connect" className={COLUMN_LABEL}>
                {t("footer.connect")}
              </p>
              <ul aria-labelledby="footer-connect" className={COLUMN_LIST}>
                <li>
                  <a
                    href={whatsappLink(
                      t("wa.knowMore", { shop: t.lang === "ur" ? t("shop.name") : SITE.name }),
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(FOOTER_LINK, "gap-2")}
                  >
                    <WhatsAppIcon className="h-4 w-4 text-gold" />
                    WhatsApp
                  </a>
                </li>
                {(
                  [
                    ["TikTok", SITE.tiktok],
                    ["Instagram", SITE.instagram],
                    ["Facebook", SITE.facebook],
                  ] as const
                ).map(([name, href]) => (
                  <li key={name}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={FOOTER_LINK}
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Where to come, when, and the numbers that are answered. */}
        <div className="mt-14 grid gap-8 border-t border-gold/25 pt-8 md:grid-cols-12 md:items-start">
          <address className="grid gap-x-8 gap-y-5 text-[15px] not-italic leading-relaxed text-champagne/75 sm:grid-cols-2 md:col-span-9 xl:grid-cols-[1fr_1fr_auto]">
            <div>
              <p id="footer-visit" className={COLUMN_LABEL}>
                {t("footer.visit")}
              </p>
              <p className="mt-1.5">{t("shop.address")}</p>
            </div>
            <div className="sm:pt-[1.875rem]">
              <p className="nums">{t("footer.hours")}</p>
              <p>{t("footer.closed")}</p>
            </div>
            {/*
              Each name with its number under it, and the two side by side.
              Below xl there is no room for them beside the hours, so they take
              the next row. On a touch screen both links are 44px tall, so they
              lean towards each other to stay a pair.
            */}
            <div className="flex flex-wrap gap-x-6 gap-y-3 sm:col-span-2 sm:gap-x-8 xl:col-span-1 xl:pt-[1.875rem] pointer-coarse:gap-y-0">
              {PEOPLE.map((person) => (
                <p key={person.slug} className="flex flex-col items-center">
                  {/* Whose number it is, and the way to their visiting card. */}
                  <Link
                    to="/card/$slug"
                    params={{ slug: person.slug }}
                    className={cn(
                      FOOTER_LINK,
                      "font-semibold text-ivory underline decoration-gold/50 underline-offset-4 pointer-coarse:items-end",
                    )}
                  >
                    {t.lang === "ur" ? person.nameUr : person.name}
                  </Link>
                  <a
                    // Strip spaces: a dialler will not parse "+92 321 7759959".
                    href={`tel:${person.phone.replace(/\s/g, "")}`}
                    className={cn(FOOTER_LINK, "nums pointer-coarse:items-start")}
                  >
                    <bdi>{person.phone}</bdi>
                  </a>
                </p>
              ))}
            </div>
          </address>

          {/*
            The app, for the customer who comes back for the rate rather than
            for a piece. This footer's own button rather than Google's badge,
            which is fixed artwork they ask not be redrawn.
          */}
          <div className="hide-in-app md:col-span-3 md:justify-self-end">
            <a
              href={SITE.playStore}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-3 rounded-action border border-gold/45 px-5 py-2.5 transition-colors hover:border-gold hover:bg-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <GooglePlayIcon className="h-6 w-6 shrink-0 text-gold transition-colors group-hover:text-primary" />
              <span className="leading-tight">
                <span className="block text-xs text-champagne/75 transition-colors group-hover:text-primary/80">
                  {t("footer.getItOn")}
                </span>
                <span className="block text-sm font-semibold text-champagne transition-colors group-hover:text-primary">
                  Google Play
                </span>
              </span>
            </a>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-gold/25 pt-5 text-[13px] text-champagne/70">
          <div className="flex items-center gap-1">
            <p className="nums">
              © {new Date().getFullYear()} {SITE.name}
            </p>
            {/*
              The way in for the shop, so nobody has to remember the address.

              rel="nofollow" because this is the one link on the site pointing
              somewhere no search engine should go. It hides nothing: the panel
              is guarded by the sign-in and by row-level security underneath it,
              not by the address being hard to guess.

              hide-in-app: not shown inside the Android app. Staff reach the
              panel from a browser.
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
          </div>

          {/* Build credit, kept quiet and last in the reading order. */}
          <p className="flex items-center gap-2">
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
