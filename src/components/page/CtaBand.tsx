import { ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";

import { SITE, STORES, whatsappLink } from "@/lib/site";

/**
 * The closing call to action on an inner page.
 *
 * One primary action — WhatsApp, which is how most customers reach the shop —
 * and a phone call beside it. The shop's hours sit underneath so nobody makes a
 * Friday trip.
 */
export function CtaBand({
  title,
  description,
  whatsappMessage,
}: {
  title: string;
  description: string;
  /** Prefilled WhatsApp text, so the shop knows where the customer came from. */
  whatsappMessage: string;
}) {
  const store = STORES[0];
  const phone = SITE.phones[0];

  return (
    <section className="band-y px-4 sm:px-6 lg:px-8">
      <Reveal className="mx-auto grid max-w-7xl gap-8 rounded-2xl bg-champagne/45 px-6 py-10 sm:px-10 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-16 lg:py-16">
        <div className="lg:col-span-7">
          <h2 className="type-heading text-primary">{title}</h2>
          <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-ink/80">{description}</p>
        </div>
        <div className="lg:col-span-5">
          <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
            <ActionLink
              href={whatsappLink(whatsappMessage)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ask on WhatsApp
            </ActionLink>
            {phone ? (
              <ActionLink variant="outline" href={`tel:${phone.replace(/\s/g, "")}`}>
                Call <span className="nums">{phone}</span>
              </ActionLink>
            ) : null}
          </div>
          {store ? (
            <p className="mt-5 text-[13px] leading-relaxed text-ink/75 lg:text-end">
              {store.name}, {store.city}
              <br />
              {store.hours}. {store.closed}.
            </p>
          ) : null}
        </div>
      </Reveal>
    </section>
  );
}
