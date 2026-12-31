import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Phone } from "lucide-react";

import founderPortrait from "@/assets/founder.webp";
import workshopImage from "@/assets/story-workshop.webp";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

import { SITE, STORES } from "@/lib/site";
import { EnglishMain } from "@/components/page/EnglishMain";

const FOUNDED = 1980;

/** A son's name in the text, which opens his visiting card. */
const SON_LINK =
  "font-semibold text-ink underline decoration-gold underline-offset-4 transition-colors hover:text-gold-deep";

export const Route = createFileRoute("/haji-ashraf-siddiqui")({
  head: () => {
    const title = `${SITE.founder} — Founder · ${SITE.name}`;
    const description = `${SITE.founder} founded Al-Madina Jewellers in ${FOUNDED}. He is Chairman of the Sarafa Association, Mandi Bahauddin, and runs a physiotherapy clinic.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        { property: "og:url", content: `${SITE.origin}/haji-ashraf-siddiqui` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}/haji-ashraf-siddiqui` }],
    };
  },
  component: FounderPage,
});

/** The offices he holds, as the shop gave them. */
const OFFICES = [
  { role: "Chairman", body: "Sarafa Association, Mandi Bahauddin" },
  { role: "Member", body: "All Pakistan Sarafa Association" },
  { role: "Executive Member", body: "Chamber of Commerce, Mandi Bahauddin" },
];

const LIFE = [
  {
    when: String(FOUNDED),
    title: "He opens the shop",
    body: "A single counter in Sarafa Market, after years of struggle that did not look, at the time, like they were leading anywhere.",
  },
  {
    when: "1995",
    title: "He takes up physiotherapy",
    body: "He has served people through it ever since, and now runs a physiotherapy clinic.",
  },
  {
    when: "Today",
    title: "His sons serve the shop",
    body: (
      <>
        <Link to="/card/$slug" params={{ slug: "bilal-ashraf" }} className={SON_LINK}>
          Bilal Ashraf
        </Link>{" "}
        and{" "}
        <Link to="/card/$slug" params={{ slug: "umair-ashraf-siddiqui" }} className={SON_LINK}>
          Umair Ashraf Siddiqui
        </Link>{" "}
        are at the counter, in the same market. What he built was a way of dealing with people, and
        they have not found a reason to change it.
      </>
    ),
  },
];

/** The principles the shop still runs on, each traced back to him. */
const PRINCIPLES = [
  {
    title: "Weigh it in front of the customer",
    body: "He set the scale on the counter where the buyer could see it, not behind it. Every piece sold in this shop is still weighed in front of the person buying it, and the weight on the bill is the weight in the hand.",
  },
  {
    title: "Hallmark everything",
    body: "Purity is not a promise to be taken on trust when it can be stamped. He would not sell a piece he could not vouch for, which meant knowing exactly what was in it.",
  },
  {
    title: "Stand behind it for life",
    body: "A piece bought here can be brought back here. The lifetime buy-back is not a marketing line the shop added later — it is the same undertaking he gave across the counter in 1980.",
  },
];

/**
 * A profile of the founder, linked from Our Story. The address is his name, so
 * it reads as his page when it is shared and matches what people search for.
 *
 * Deliberately restrained on biography. What is written here is what the shop
 * has told us — the year, the struggle behind the opening, his offices, the
 * clinic, his sons, and the three rules that still run the counter. Inventing anecdotes about a real
 * person to fill a layout would be the one unforgivable thing on a page like
 * this, so the design carries the weight instead of the copy.
 */
function FounderPage() {
  const shop = STORES[0];

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <EnglishMain>
        {/* Portrait and name, on the deep green the cutout was made for. */}
        <section className="relative overflow-hidden bg-primary">
          <div className="mx-auto grid max-w-7xl gap-0 px-4 sm:px-6 lg:grid-cols-[1fr_auto] lg:gap-12 lg:px-8">
            <div className="flex flex-col justify-center pb-10 pt-10 lg:pb-32 lg:pt-20">
              <nav aria-label="Breadcrumb">
                <ol className="flex flex-wrap items-center gap-1.5 text-[13px] text-champagne/70">
                  <li>
                    <Link to="/" className="transition-colors hover:text-gold">
                      Home
                    </Link>
                  </li>
                  <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <li>
                    <Link to="/our-story" className="transition-colors hover:text-gold">
                      Our Story
                    </Link>
                  </li>
                  <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <li aria-current="page" className="text-gold">
                    Founder
                  </li>
                </ol>
              </nav>

              <h1 className="mt-8 type-hero text-ivory">{SITE.founder}</h1>

              <p className="mt-8 max-w-md text-lg leading-relaxed text-champagne/90">
                Founder of {SITE.name}. He opened it in {FOUNDED}, in Sarafa Market, Mandi
                Bahauddin.
              </p>
              <ActionLink
                className="mt-8 self-start"
                href={`tel:${SITE.founderPhone.replace(/\s/g, "")}`}
              >
                <Phone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Call {SITE.founderPhone}
              </ActionLink>
            </div>

            {/*
              The portrait is a cut-out with a transparent background, so it
              stands directly on the green rather than sitting in a photographic
              box. Aligned to the bottom so he rises out of the band.
            */}
            <div className="relative flex items-end justify-center lg:justify-end lg:pt-14">
              <img
                src={founderPortrait}
                alt={`${SITE.founder}, founder of ${SITE.name}`}
                width={1160}
                height={1356}
                fetchPriority="high"
                className="relative z-10 w-72 max-w-full drop-shadow-2xl sm:w-96 lg:w-[27rem]"
              />
              {/* A soft gold pool behind him, so the cut-out edge never reads as a sticker. */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/2 h-3/4 w-[34rem] max-w-none -translate-x-1/2 rounded-full bg-gold/10 blur-3xl"
              />
            </div>
          </div>
        </section>

        {/*
          His offices, on a brass plate: the thing screwed to the door of an
          association's office or a clinic. It laps over the foot of the hero, so
          the portrait stands behind it rather than ending on a cut edge.
        */}
        <section aria-labelledby="offices" className="relative z-10 -mt-12 px-4 sm:px-6 lg:px-8">
          <h2 id="offices" className="sr-only">
            Offices he holds
          </h2>
          <div className="mx-auto max-w-7xl rounded-2xl bg-[linear-gradient(105deg,var(--gold)_0%,var(--gold-light)_28%,var(--gold)_52%,var(--gold-light)_78%,var(--gold)_100%)] p-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_18px_40px_oklch(0.16_0.035_160/0.28)] lg:max-w-[76rem]">
            <ul className="grid rounded-xl border border-primary/30 px-6 md:grid-cols-3 md:px-0 md:py-8">
              {OFFICES.map((office) => (
                <li
                  key={office.role}
                  className="border-primary/25 py-6 not-first:border-t md:px-8 md:py-1 md:not-first:border-l md:not-first:border-t-0"
                >
                  <p className="type-heading text-primary-deep">{office.role}</p>
                  <p className="mt-2 text-base font-medium leading-snug text-primary">
                    {office.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="section-y">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.35fr] lg:gap-20 lg:px-8">
            <Reveal>
              <img
                src={workshopImage}
                alt="Goldsmith working at the bench in the Al-Madina workshop"
                loading="lazy"
                className="aspect-[3/2] w-full rounded-2xl object-cover lg:aspect-auto lg:h-full lg:object-[46%_50%]"
              />
            </Reveal>

            <div>
              <SectionHeading title="A shop, and then a clinic" />

              <ol className="mt-10">
                {LIFE.map((step) => (
                  <li
                    key={step.when}
                    className="grid gap-x-10 gap-y-3 border-gold/40 py-8 first:pt-0 last:pb-0 not-first:border-t sm:grid-cols-[8rem_1fr]"
                  >
                    <p className="type-heading text-gold-deep">{step.when}</p>
                    <div>
                      <h3 className="type-sub text-primary">{step.title}</h3>
                      <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-warmgrey">
                        {step.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* His rule, set as a single editorial statement. */}
        <section className="section-y bg-champagne/40">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <Reveal>
              <blockquote className="type-title text-primary">
                “The weight on the bill is the weight in your hand.”
              </blockquote>
              <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-ink/75">
                The rule he repeated to every customer.
              </p>
            </Reveal>
          </div>
        </section>

        {/* What he set down, stated as the shop's working rules. */}
        <section className="section-y">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              title="Three rules, still running the counter"
              description="Nothing here is a policy the shop adopted later. Each one is his, and each one is still checkable by anyone who walks in."
            />

            <div className="mt-8 grid gap-10 md:grid-cols-3">
              {PRINCIPLES.map((principle, i) => (
                <Reveal key={principle.title} delay={(i % 3) * 80}>
                  <article className="border-t border-gold/50 pt-6">
                    <h3 className="type-sub text-primary">{principle.title}</h3>
                    <p className="mt-4 text-base leading-relaxed text-warmgrey">{principle.body}</p>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section className="section-y bg-primary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              tone="light"
              title="Come and see the shop he built"
              description={shop && `${shop.address}. ${shop.hours}. ${shop.closed}.`}
              aside={
                <div className="flex flex-col gap-3 sm:flex-row">
                  <ActionLink href="/stores">Find the shop</ActionLink>
                  <ActionLink variant="ghostLight" href="/our-story">
                    Read our story
                  </ActionLink>
                </div>
              }
            />
          </div>
        </section>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
