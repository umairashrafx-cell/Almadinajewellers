import { createFileRoute } from "@tanstack/react-router";
import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";

import storeFront from "@/assets/store-front.webp";

import { PageHero } from "@/components/page/PageHero";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";
import { StoreSchema } from "@/components/seo/StoreSchema";
import { SITE, STORES, directionsUrl, mapEmbedUrl, reviewUrl } from "@/lib/site";
import { EnglishMain } from "@/components/page/EnglishMain";

export const Route = createFileRoute("/stores")({
  head: () => {
    const store = STORES[0]!;
    const title = `Visit Us — ${store.name}, ${store.city} · ${SITE.name}`;
    const description = `${SITE.name} at ${store.address}. Open ${store.hours}. ${store.closed}. Call ${store.phones[0]} or message us on WhatsApp.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}/stores` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}/stores` }],
    };
  },
  component: StoresPage,
});

function StoresPage() {
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <StoreSchema />

      <EnglishMain>
        <PageHero
          title="Visit us"
          intro="Come in and see the pieces in person. The whole range is at the counter, and every weight is checked in front of you."
          trail={[{ name: "Stores", path: "/stores" }]}
        />

        <section className="section-first mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="space-y-16">
            {STORES.map((store) => (
              <Reveal key={store.name}>
                <article className="grid gap-10 lg:grid-cols-2 lg:gap-16">
                  <div>
                    {/*
                      The shopfront, which is what a page headed "Visit Us" is
                      for: the one photograph that tells somebody standing in
                      Sarafa Market they have found the right door. It replaces
                      a close-up of a necklace, whose alt had to say outright
                      that it was not the premises.

                      Heavier than what it replaces — 242KB against 38KB — and
                      that is the picture, not the encoding: a lattice screen, a
                      chandelier and four lit cases give a webp encoder very
                      little it can throw away. Re-encoding the supplied file at
                      quality 80 took 405KB down to 242KB with no visible change
                      at 4x magnification on the smallest text in the frame,
                      which is as far as a second lossy pass is worth pushing.
                      It sits below the fold on a secondary page and loads
                      lazily, so the weight falls on somebody who has already
                      decided to come in.
                    */}
                    <img
                      src={storeFront}
                      alt="The Al-Madina Jewellers shopfront in Sarafa Market: a lit glass frontage under a black and gold name board in Urdu and English, with display cases and seating inside"
                      loading="lazy"
                      width={1448}
                      height={1086}
                      className="aspect-[4/3] w-full rounded-2xl object-cover"
                    />

                    {/* Map */}
                    <div className="mt-6 aspect-[4/3] w-full overflow-hidden border border-gold/30 rounded-xl">
                      <iframe
                        title={`Map of ${SITE.name}, ${store.name}`}
                        src={mapEmbedUrl(store.mapEmbedQuery)}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        className="h-full w-full"
                      />
                    </div>
                  </div>

                  <div>
                    <h2 className="type-heading text-primary">
                      {store.name}, {store.city}
                    </h2>

                    <dl className="mt-8 space-y-6 text-sm">
                      <Detail icon={MapPin} label="Address">
                        <address className="not-italic leading-relaxed text-ink">
                          {store.address}
                        </address>
                      </Detail>

                      <Detail icon={Clock} label="Opening hours">
                        <p className="nums text-ink">{store.hours}</p>
                        <p className="mt-1 text-ink">{store.closed}</p>
                      </Detail>

                      <Detail icon={Phone} label="Phone">
                        <ul className="space-y-1">
                          {store.phones.map((phone) => (
                            <li key={phone}>
                              <a
                                href={`tel:${phone.replace(/\s/g, "")}`}
                                className="nums inline-flex min-h-10 items-center text-ink transition-colors hover:text-gold-deep"
                              >
                                {phone}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </Detail>

                      <Detail icon={MessageCircle} label="WhatsApp">
                        <a
                          href={`https://wa.me/${store.whatsapp}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="nums inline-flex min-h-10 items-center text-ink transition-colors hover:text-gold-deep"
                        >
                          {SITE.whatsappDisplay}
                        </a>
                      </Detail>
                    </dl>

                    <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                      <ActionLink
                        href={directionsUrl(store.mapQuery, store.placeId)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Get directions
                      </ActionLink>
                      <ActionLink variant="outline" href="/bridal#consultation">
                        Book a consultation
                      </ActionLink>
                    </div>

                    <p className="mt-8 text-[13px] leading-relaxed text-warmgrey">
                      Coming from out of town? Message us before you travel and we will have the
                      pieces you want to see ready at the counter.
                    </p>

                    {/*
                      Aimed at someone who has already bought, so it stays a
                      quiet line rather than a third button competing with the
                      two actions above.
                    */}
                    <p className="mt-4 text-[13px] leading-relaxed text-warmgrey">
                      Bought from us before?{" "}
                      <a
                        href={reviewUrl(store.placeId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border-b border-gold/50 pb-0.5 text-ink transition-colors hover:text-gold-deep"
                      >
                        Leave a review on Google
                      </a>{" "}
                      — it is how families in {store.city} find us.
                    </p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gold" strokeWidth={1.5} aria-hidden="true" />
      <div>
        <dt className="text-sm font-medium text-ink">{label}</dt>
        <dd className="mt-1.5">{children}</dd>
      </div>
    </div>
  );
}
