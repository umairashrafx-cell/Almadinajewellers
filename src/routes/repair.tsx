import { createFileRoute } from "@tanstack/react-router";
import { ClipboardCheck, Flame, Gem, Link2, Ruler, Search, Sparkles, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { CtaBand } from "@/components/page/CtaBand";
import { FaqSection } from "@/components/page/Faq";
import { PageHero } from "@/components/page/PageHero";
import { PageShell } from "@/components/page/PageShell";
import { StepList, type StepItem } from "@/components/page/StepList";
import { ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

import { faqTopic } from "@/lib/faq";
import { SITE, whatsappLink } from "@/lib/site";

const PATH = "/repair";

export const Route = createFileRoute("/repair")({
  head: () => {
    const title = `Jewellery Repair in Mandi Bahauddin — ${SITE.name}`;
    const description =
      "Gold and silver jewellery repair at Al-Madina Jewellers, Sarafa Market, Mandi Bahauddin: soldering, ring resizing, clasps, re-stringing, loose stones and polishing. Examined and quoted at the counter before any work begins.";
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
  component: RepairPage,
});

/**
 * Repair and restoration — marammat, as it is asked for at the counter.
 *
 * The shop has always done this; it had no page, which meant somebody with a
 * broken chain had no way of knowing from the website that they could bring
 * it in. That is the whole job of this page, so it says what can be mended
 * and what the visit is like, and nothing it cannot stand behind.
 *
 * NO PRICES AND NO PROMISED DATES, deliberately. A repair is quoted on the
 * piece in front of you — a snapped box chain and a snapped rope chain are
 * not the same work — and the shop agrees the charge before it starts. A
 * figure invented for a web page would be a figure the counter has to argue
 * with. The same reason the timing is given as "told when you leave it"
 * rather than a number of days.
 */

const WORK: { title: string; body: string; icon: LucideIcon }[] = [
  {
    title: "Chains & clasps",
    body: "A snapped chain soldered, a worn clasp or spring ring replaced, a bent link straightened. Bring both halves if it has broken clean.",
    icon: Link2,
  },
  {
    title: "Ring resizing",
    body: "Sized up or down. A plain band resizes easily; a band set with stones or carved all the way round is looked at first, because not every ring can be cut safely.",
    icon: Ruler,
  },
  {
    title: "Soldering & joins",
    body: "Earring posts, bangle hinges, pendant bails and old joins that have opened up, closed again in matching gold.",
    icon: Flame,
  },
  {
    title: "Loose stones",
    body: "A claw tightened or rebuilt and a stone re-seated. A stone that is already lost can be matched and replaced, which is quoted separately.",
    icon: Gem,
  },
  {
    title: "Polishing & cleaning",
    body: "Scratches taken back and the shine brought up. Cleaning and polishing of a piece bought here is free, as it always has been.",
    icon: Sparkles,
  },
  {
    title: "Re-stringing",
    body: "Pearl and bead strands re-strung, and silver pieces that have gone black cleaned back.",
    icon: Wrench,
  },
];

const STEPS: StepItem[] = [
  {
    title: "Bring it in",
    body: "Come to the counter in Sarafa Market with the piece. Send a photograph on WhatsApp first if you want to know whether it is something we do.",
    icon: Search,
  },
  {
    title: "Examined in front of you",
    body: "The piece is weighed and looked over at the counter, and you are told what is wrong with it and what mending it needs.",
    icon: ClipboardCheck,
  },
  {
    title: "Quoted before any work",
    body: "The charge is told to you, and how long the piece will be with us. Nothing is touched until you agree to it, and you are free to take the piece away.",
    icon: Wrench,
  },
  {
    title: "Weighed back",
    body: "When you collect it, the piece is weighed again in front of you so the gold that went in is the gold that comes out.",
    icon: Sparkles,
  },
];

const WHATSAPP_MESSAGE =
  "Assalam-o-Alaikum, I have a piece that needs repair. Can you tell me if you can mend it?";

function RepairPage() {
  return (
    <PageShell>
      <PageHero
        title="Repair & restoration"
        intro="Marammat at the counter: chains soldered, rings resized, clasps replaced, loose stones re-set and old pieces polished back. Examined in front of you and quoted before anything is touched."
        trail={[
          { name: "Services", path: "/services" },
          { name: "Repair", path: PATH },
        ]}
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <ActionLink
            href={whatsappLink(WHATSAPP_MESSAGE)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Send a photo on WhatsApp
          </ActionLink>
          <ActionLink variant="ghostLight" href="/stores">
            Find the shop
          </ActionLink>
        </div>
      </PageHero>

      <section className="section-y mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="What we mend"
          title="Most of what comes across the counter"
          description="Gold and silver, bought here or anywhere else. If it is something we cannot do, we will say so rather than attempt it."
          strong
        />
        <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {WORK.map((item, i) => (
            <Reveal key={item.title} delay={i * 70}>
              <article className="h-full border border-gold/30 bg-card p-6 shadow-[var(--shadow-soft)] sm:p-8">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-champagne/60">
                  <item.icon className="h-[22px] w-[22px] text-gold-deep" strokeWidth={1.6} />
                </span>
                <h3 className="mt-6 font-display text-2xl font-light text-primary">{item.title}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-ink/80">{item.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section-y bg-champagne/25">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="How it works"
            title="Nothing is touched before you agree"
            description="A repair is priced on the piece itself, so the charge is worked out with it in front of you and told to you before the work starts."
            strong
          />
          <div className="mt-14">
            <StepList steps={STEPS} />
          </div>
          <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-relaxed text-ink/75">
            Cleaning and polishing is free on any piece bought from Al-Madina Jewellers.
          </p>
        </div>
      </section>

      <FaqSection topics={[faqTopic("visiting"), faqTopic("purity")]} name="repair-faq" />

      <CtaBand
        eyebrow="Bring it to the counter"
        title="Send us a photograph first"
        description="Message a picture of the piece on WhatsApp and we will tell you whether it can be mended and what the visit will involve, before you make the trip."
        whatsappMessage={WHATSAPP_MESSAGE}
      />
    </PageShell>
  );
}
