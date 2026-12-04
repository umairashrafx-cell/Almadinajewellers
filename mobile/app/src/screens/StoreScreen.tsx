import { Clock, MapPin, Navigation, Phone } from "lucide-react";

import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { SITE, STORES, directionsUrl, openPlaceUrl, whatsappLink } from "@/lib/site";

import { AppLink } from "../components/AppButton";
import { useSharedT } from "@/lib/strings/shared";

import { useT } from "../lib/strings";

/**
 * Where the shop is, written down on the phone.
 *
 * Nothing on this screen is fetched. The branch, its hours and its numbers
 * come from the same config the website is built from, which means they are in
 * the APK and readable in a basement, in a bazaar, on a train — wherever
 * somebody has stopped needing a website and started needing an address.
 *
 * The Friday closure is said twice over, once in the hours and once on its own
 * line, because a wasted trip is the one thing this screen exists to prevent.
 */
export function StoreScreen() {
  const t = useT();
  return (
    <div className="px-4 pt-6 pb-10">
      <h1 className="font-display text-2xl font-light tracking-wide text-primary">
        {t("store.title")}
      </h1>
      <div className="hairline mt-5 max-w-24" />

      <p className="mt-5 text-sm leading-relaxed text-warmgrey">
        {t("store.serving", { proprietor: SITE.proprietor, year: SITE.founded })}
      </p>

      <div className="mt-7 grid gap-6">
        {STORES.map((store) => (
          <Branch key={store.name} store={store} />
        ))}
      </div>
    </div>
  );
}

function Branch({ store }: { store: (typeof STORES)[number] }) {
  const t = useT();
  const s = useSharedT();
  const ur = t.lang === "ur";
  return (
    <section className="card-lift overflow-hidden rounded-2xl border border-gold/15 bg-white">
      <header className="border-b border-gold/20 px-5 py-4">
        <h2 className="font-display text-xl font-light tracking-wide text-primary">
          {ur ? s("shop.marketName") : store.name}
        </h2>
        <p className="mt-1 text-[11px] tracking-widest text-warmgrey uppercase">
          {ur ? s("shop.town") : store.city}
        </p>
      </header>

      <dl className="divide-y divide-gold/15">
        <Line icon={MapPin} label={t("store.address")}>
          {ur ? s("shop.address") : store.address}
        </Line>

        <Line icon={Clock} label={t("store.hours")}>
          {ur ? s("shop.hours") : store.hours}
          <span className="mt-1 block font-semibold text-ink">
            {ur ? s("shop.friday") : store.closed}
          </span>
        </Line>
      </dl>

      {/*
        All of these leave the app, which is what they are for: Capacitor hands
        a tel:, a wa.me or a maps link to whatever the phone uses for it, since
        neither host is in allowNavigation.

        Calling comes first, and is a button rather than a line of underlined
        text in the list above.

        Ringing a jeweller is the commonest thing anybody does with a shop's
        details — more than route-finding, in a town where everybody knows
        where Sarafa Market is — and it was the only one of the three that was
        not a button. It was a 20px underlined line in a definition list, the
        smallest target on a screen built for somebody who has stopped needing
        a website and started needing to reach the shop. Both numbers get their
        own button, because a single Call button would have to choose one and
        would choose wrong half the time.
      */}
      <div className="grid gap-3 px-5 py-5">
        {store.phones.map((phone) => (
          <AppLink key={phone} variant="quiet" href={`tel:${phone.replace(/\s/g, "")}`}>
            <Phone className="h-4 w-4 text-gold-deep" aria-hidden />
            <span className="nums" dir="ltr">
              {phone}
            </span>
          </AppLink>
        ))}

        <AppLink variant="gold" href={directionsUrl(store.mapQuery, store.placeId)}>
          <Navigation className="h-4 w-4" aria-hidden />
          {t("store.directions")}
        </AppLink>

        {/*
          WhatsApp in WhatsApp's own green and under its own mark, the way it
          is in the drawer and at the end of a custom order. A customer
          scanning for it recognises the colour before they read anything, and
          the shop's enquiries all arrive there.
        */}
        <AppLink
          href={whatsappLink(t("wa.question"))}
          className="bg-[#25D366] text-white hover:bg-[#1fb356] active:bg-[#1fb356]"
        >
          <WhatsAppIcon className="h-4 w-4" aria-hidden />
          WhatsApp
        </AppLink>

        <a
          href={openPlaceUrl(store.mapEmbedQuery, store.placeId)}
          className="pt-1 text-center text-[11px] tracking-widest text-warmgrey uppercase underline decoration-gold/40 underline-offset-4"
        >
          {t("store.reviews")}
        </a>
      </div>
    </section>
  );
}

function Line({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 px-5 py-4">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" aria-hidden />
      <div className="min-w-0 flex-1">
        <dt className="text-[10px] tracking-widest text-warmgrey uppercase">{label}</dt>
        <dd className="mt-1 text-sm leading-relaxed text-ink">{children}</dd>
      </div>
    </div>
  );
}
