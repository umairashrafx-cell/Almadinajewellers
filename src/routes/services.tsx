import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, Hammer, RefreshCcw, Tag, Truck, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { CtaBand } from "@/components/page/CtaBand";
import { PageHero } from "@/components/page/PageHero";
import { PageShell } from "@/components/page/PageShell";
import { GoldRateStrip } from "@/components/home/GoldRateStrip";
import { ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

import { SERVICES } from "@/lib/services";
import { SITE, whatsappLink } from "@/lib/site";

const PATH = "/services";

export const Route = createFileRoute("/services")({
  head: () => {
    const title = `Our Services — ${SITE.name}, Mandi Bahauddin`;
    const description =
      "Sell your gold, order a piece made to your own design, or have jewellery repaired at Al-Madina Jewellers, Sarafa Market, Mandi Bahauddin. Weighed in front of you and priced before you agree.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}${PATH}` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}${PATH}` }],
    };
  },
  component: ServicesPage,
});

/**
 * The three things the shop does to a piece, on one page.
 *
 * It is what the Services pill in the header opens, which is the reason it
 * has to exist rather than the menu being the only way in: a touch screen has
 * no hover, so a tap on the pill must land somewhere. It is also the page a
 * search for "jewellery repair Mandi Bahauddin" can find, where the menu is
 * invisible to a crawler's idea of a page.
 *
 * The cards come from SERVICES in src/lib/services.ts — the same list the
 * header menu is built from, so the menu and this page cannot disagree about
 * what the shop offers.
 */

const ICONS: Record<string, LucideIcon> = {
  "/sell-your-gold": Tag,
  "/custom-order": Hammer,
  "/repair": Wrench,
};

/** Pages that are not a service but answer the question that follows one. */
const ALSO: { title: string; body: string; to: string; icon: LucideIcon }[] = [
  {
    title: "Buy-back & exchange",
    body: "Bring a piece back with its bill at any time and it is bought back against the rate on the day you return.",
    to: "/buy-back-exchange",
    icon: RefreshCcw,
  },
  {
    title: "Hallmarking & purity",
    body: "What 22K, 18K and 925 mean on your jewellery, and how every piece is stamped and weighed.",
    to: "/hallmarking",
    icon: BadgeCheck,
  },
  {
    title: "Delivery & payment",
    body: "Insured delivery across Pakistan, free once a piece is paid for in full, and the ways you can pay.",
    to: "/delivery-payment",
    icon: Truck,
  },
];

const WHATSAPP_MESSAGE = "Assalam-o-Alaikum, I would like to ask about your services.";

function ServicesPage() {
  return (
    <PageShell>
      <PageHero
        title="Our services"
        intro="Beyond the pieces in the cases: gold bought off you at the published rate, jewellery made to your own design, and old pieces mended. All three are weighed and priced at the counter, in front of you."
        trail={[{ name: "Services", path: PATH }]}
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <ActionLink
            href={whatsappLink(WHATSAPP_MESSAGE)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ask on WhatsApp
          </ActionLink>
          <ActionLink variant="ghostLight" href="/stores">
            Find the shop
          </ActionLink>
        </div>
      </PageHero>

      <section className="section-y mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="What we do"
          title="Three things, done at the counter"
          description="Nothing here is quoted over the phone and settled later. The piece is in front of you, the scale is on the counter, and the figure is agreed before any work or any payment."
          strong
        />
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {SERVICES.map((service, i) => {
            const Icon = ICONS[service.path] ?? Wrench;
            return (
              <Reveal key={service.path} delay={i * 80}>
                <Link
                  to={service.path}
                  className="group flex h-full flex-col border border-gold/30 bg-card p-6 shadow-[var(--shadow-soft)] transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-1 hover:border-gold hover:shadow-[var(--shadow-lift)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid sm:p-8"
                >
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-champagne to-champagne/40">
                    <Icon className="h-6 w-6 text-gold-deep" strokeWidth={1.6} />
                  </span>
                  <h2 className="mt-7 font-display text-3xl font-light text-primary">
                    {service.title}
                  </h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-ink/80">{service.blurb}</p>
                  <span className="mt-6 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-deep">
                    Read more
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none rtl:rotate-180"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      <GoldRateStrip />

      <section className="section-y bg-champagne/25">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Also worth knowing"
            title="What usually comes next"
            description="The three questions customers ask once the piece is theirs."
            strong
          />
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {ALSO.map((item, i) => (
              <Reveal key={item.to} delay={i * 80}>
                <Link
                  to={item.to}
                  className="group flex h-full flex-col border border-gold/25 bg-card p-6 transition-colors duration-300 hover:border-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid"
                >
                  <item.icon className="h-6 w-6 text-gold-deep" strokeWidth={1.6} />
                  <h3 className="mt-5 font-display text-2xl font-light text-primary transition-colors group-hover:text-gold-deep">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink/80">{item.body}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CtaBand
        eyebrow="Before you make the trip"
        title="Ask us first"
        description="Send a photograph or a question on WhatsApp — whether a ring can be resized, what your old gold is worth today, or how long a custom piece takes — and we will answer before you come."
        whatsappMessage={WHATSAPP_MESSAGE}
      />
    </PageShell>
  );
}
