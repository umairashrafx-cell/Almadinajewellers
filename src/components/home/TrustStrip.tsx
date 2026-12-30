import { BadgeCheck, Gem, RefreshCcw, Truck } from "lucide-react";
import { useT } from "@/lib/strings/site";

const ITEMS = [
  { Icon: BadgeCheck, label: "home.trust.hallmarked" },
  { Icon: Gem, label: "home.trust.silver" },
  { Icon: RefreshCcw, label: "home.trust.buyBack" },
  { Icon: Truck, label: "home.trust.delivery" },
] as const;

/** The four things the shop stands behind, in one line under the hero. */
export function TrustStrip() {
  const t = useT();
  return (
    <section className="border-b border-gold/25 bg-ivory">
      <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-x-5 gap-y-5 px-4 py-7 sm:px-6 lg:grid-cols-4 lg:gap-x-8 lg:px-8 lg:py-8">
        {ITEMS.map(({ Icon, label }) => (
          <li key={label} className="flex items-start gap-3">
            <Icon
              className="mt-0.5 h-5 w-5 shrink-0 text-gold-mid"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span className="text-sm font-medium leading-snug text-ink lg:text-[15px]">
              {t(label)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
