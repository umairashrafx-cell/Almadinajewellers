import { BadgeCheck, Gem, RefreshCcw, Truck } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { useT } from "@/lib/strings/site";

const ITEMS = [
  { Icon: BadgeCheck, label: "home.trust.hallmarked" },
  { Icon: Gem, label: "home.trust.silver" },
  { Icon: RefreshCcw, label: "home.trust.buyBack" },
  { Icon: Truck, label: "home.trust.delivery" },
] as const;

/** Four thin-icon trust points below the hero. */
export function TrustStrip() {
  const t = useT();
  return (
    <section className="bg-ivory">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {/*
          Each point sits in a gold ring rather than floating as a 24px
          outline on ivory, and the labels are balanced across their lines, so
          "Insured Delivery, Confirmed On WhatsApp" no longer drops a single
          orphaned word under the other three.
        */}
        <ul className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {ITEMS.map(({ Icon, label }, i) => (
            <Reveal
              as="li"
              key={label}
              delay={i * 80}
              className="group flex flex-col items-center gap-4 text-center"
            >
              <span className="grid h-14 w-14 place-items-center rounded-full border border-gold/45 bg-gradient-to-b from-white to-muted text-gold-mid shadow-[var(--shadow-soft)] transition-colors duration-500 group-hover:border-gold">
                <Icon className="h-6 w-6" strokeWidth={1.1} aria-hidden="true" />
              </span>
              <span className="max-w-[15ch] text-balance text-[11px] font-medium uppercase leading-[1.7] tracking-[0.2em] text-warmgrey">
                {t(label)}
              </span>
            </Reveal>
          ))}
        </ul>
      </div>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="hairline" />
      </div>
    </section>
  );
}
