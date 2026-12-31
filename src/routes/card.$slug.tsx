import { useState } from "react";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { Phone, UserRoundPlus } from "lucide-react";

import brandMark from "@/assets/brand/mark.svg";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { EnglishMain } from "@/components/page/EnglishMain";
import { ActionLink } from "@/components/ui/ActionButton";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";

import { shareOnWhatsApp } from "@/lib/share";
import { PEOPLE, SITE, STORES, absoluteUrl, openPlaceUrl } from "@/lib/site";

type Person = (typeof PEOPLE)[number];

const SHOP_LINE = "Sarafa Market, Mandi Bahauddin";

export const Route = createFileRoute("/card/$slug")({
  loader: ({ params }): Person => {
    // The address his card had first. It was live and may have been sent.
    if (params.slug === "umair-ashraf-siddiqui") {
      throw redirect({ to: "/card/$slug", params: { slug: "umair-ashraf" }, statusCode: 301 });
    }
    const person = PEOPLE.find((p) => p.slug === params.slug);
    if (!person) throw notFound();
    return person;
  },
  head: ({ loaderData: person }) => {
    if (!person) return { meta: [{ title: SITE.name }] };

    const title = `${person.name} · ${SITE.name}`;
    const description = `${person.name}, ${SITE.name}, ${SHOP_LINE}. Call ${person.phone}.`;
    const url = absoluteUrl(`/card/${person.slug}`);
    const image = absoluteUrl(`/cards/${person.slug}.jpg`);
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        { property: "og:url", content: url },
        // The card itself, so a link pasted into WhatsApp arrives as the card.
        { property: "og:image", content: image },
        { property: "og:image:width", content: "2400" },
        { property: "og:image:height", content: "1260" },
        { property: "og:image:alt", content: `${person.name}'s visiting card` },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: CardPage,
});

/**
 * One person's visiting card, to be sent rather than handed over.
 *
 * Everything on it is sized in cqw, a share of the card's own width, so it is
 * the same card on a phone and on a desk, only larger. The pictures in
 * public/cards are this component at 1200 by 630, drawn at twice the size: if
 * the card changes, take them again.
 */
function VisitingCard({ person }: { person: Person }) {
  return (
    <article
      data-visiting-card
      className="@container relative isolate aspect-[1200/630] w-full overflow-hidden rounded-2xl bg-[radial-gradient(110%_150%_at_82%_30%,var(--primary)_0%,var(--primary-deep)_78%)] shadow-[0_24px_60px_oklch(0.16_0.035_160/0.35)]"
    >
      <img
        src={brandMark}
        alt=""
        width={320}
        height={320}
        className="absolute -right-[13cqw] -top-[4cqw] -z-10 w-[56cqw] max-w-none"
      />

      <div className="absolute inset-x-[5.5cqw] top-[5cqw]">
        <p className="font-display text-[4.4cqw] font-medium leading-none text-gold-light">
          {SITE.name}
        </p>
        <h1 className="mt-[6.5cqw] max-w-[56cqw] font-display text-[8.4cqw] font-medium leading-[0.98] tracking-[-0.015em] text-balance text-ivory">
          {person.name}
        </h1>
        <p className="mt-[2cqw] text-[3.5cqw] leading-snug text-champagne">{SHOP_LINE}</p>
      </div>

      {/* The number, on the same brass as the founder's plate. */}
      <div className="absolute inset-x-0 bottom-0 flex h-[11.5cqw] items-center justify-between bg-[linear-gradient(105deg,var(--gold)_0%,var(--gold-light)_28%,var(--gold)_52%,var(--gold-light)_78%,var(--gold)_100%)] px-[5.5cqw] text-primary-deep">
        <p className="nums text-[5.2cqw] font-semibold leading-none">{person.phone}</p>
        <p className="text-[3.3cqw] font-medium leading-none">
          {SITE.origin.replace("https://www.", "")}
        </p>
      </div>
    </article>
  );
}

function CardPage() {
  const person = Route.useLoaderData();
  const [downloaded, setDownloaded] = useState(false);
  const shop = STORES[0];
  /*
   * The card's link before the map's: WhatsApp previews the first link it
   * finds, and that has to be the card.
   */
  const message = [
    `*${person.name}*`,
    `${SITE.name}, ${SHOP_LINE}`,
    person.phone,
    "",
    absoluteUrl(`/card/${person.slug}`),
    ...(shop ? ["", "Google Maps:", openPlaceUrl(shop.mapEmbedQuery, shop.placeId)] : []),
  ].join("\n");
  const button = "w-full px-3";

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <EnglishMain>
        <section className="section-first">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <VisitingCard person={person} />

            <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
              <ActionLink className={button} href={`tel:${person.phone.replace(/\s/g, "")}`}>
                <Phone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Call
              </ActionLink>
              <ActionLink
                variant="outline"
                className={button}
                href={shareOnWhatsApp(message)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsAppIcon className="h-4 w-4" />
                Share card
              </ActionLink>
              {/*
                Neither of these works inside the Android app: its WebView has
                no share sheet for a file and nothing to receive a download.
              */}
              <div className="hide-in-app [&>span]:w-full">
                <ShareCardButton
                  className={button}
                  render={() => fetch(`/cards/${person.slug}.jpg`).then((r) => r.blob())}
                  title={person.name}
                  text={message}
                  filename={`${person.slug}.jpg`}
                >
                  Share picture
                </ShareCardButton>
              </div>
              <div className="hide-in-app">
                {/*
                  An iPhone opens the contact itself. Android only downloads
                  the file, and lets no website open Contacts, so there the
                  last tap is the customer's and they have to be told of it.
                */}
                <ActionLink
                  variant="outline"
                  className={button}
                  href={`/cards/${person.slug}.vcf`}
                  onClick={() => setDownloaded(/Android/i.test(navigator.userAgent))}
                >
                  <UserRoundPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  Save contact
                </ActionLink>
              </div>
            </div>

            {downloaded ? (
              <p role="status" className="mt-5 text-center text-base font-medium text-ink">
                Now tap Open on the downloaded file to save {person.name} in your contacts.
              </p>
            ) : null}
          </div>
        </section>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
