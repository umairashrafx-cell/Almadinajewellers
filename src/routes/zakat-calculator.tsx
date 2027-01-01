import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { PageHero } from "@/components/page/PageHero";
import { ZakatCalculator } from "@/components/zakat/ZakatCalculator";

import { loadUrduFont } from "@/lib/i18n";
import { FALLBACK_SNAPSHOT, fetchRateSnapshot, formatRateStamp } from "@/lib/rates";
import { SITE } from "@/lib/site";
import { useT } from "@/lib/strings/site";
import { ZAKAT_AYAH } from "@/lib/zakat-ayah";

const PATH = "/zakat-calculator";

export const Route = createFileRoute("/zakat-calculator")({
  /*
   * Server-side, so the nisab and the rate it is worked from are in the HTML.
   * A failed read falls back to the undated snapshot, which zakatFor refuses to
   * price, and the page says the rate is not in rather than failing whole.
   */
  loader: async () => ({
    snapshot: await fetchRateSnapshot().catch(() => FALLBACK_SNAPSHOT),
  }),
  head: () => {
    const title = `Zakat Calculator — Gold, Silver & Cash at Today's Rate · ${SITE.name}`;
    const description =
      "Work out zakat on gold, silver, cash, savings and business stock in Pakistani rupees, at today's gold and silver rates. Checks the nisab of 7.5 tola gold or 52.5 tola silver for you.";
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
  component: ZakatPage,
});

function ZakatPage() {
  const { snapshot } = Route.useLoaderData();
  const t = useT();

  // The ayah is in Arabic and Urdu whichever language the page is read in.
  useEffect(() => void loadUrduFont(), []);

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <main>
        <PageHero
          title={t("nav.zakat")}
          intro={t("zakatPage.lead")}
          home={t("crumb.home")}
          trail={[{ name: t("nav.zakat"), path: PATH }]}
        >
          {snapshot.date ? (
            <p className="nums flex items-center gap-2.5 text-[15px] font-medium text-ink">
              <span className="live-dot text-gold-deep" aria-hidden="true" />
              {t("home.updated", { stamp: formatRateStamp(snapshot, t.lang) })}
            </p>
          ) : null}
        </PageHero>

        <div className="section-first mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ZakatCalculator snapshot={snapshot} path={PATH} />
        </div>

        <Ayah />
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

/** The app's zakat ayah, in Arabic with its Urdu under it. */
function Ayah() {
  return (
    <figure className="section-y mx-auto max-w-3xl px-4 text-center sm:px-6">
      <blockquote>
        <p lang="ar" dir="rtl" className="text-[26px] leading-[2] text-primary sm:text-[30px]">
          {ZAKAT_AYAH.arabic}
        </p>
        <div className="hairline mx-auto my-5 max-w-24" />
        <p lang="ur" dir="rtl" className="text-lg leading-[2] text-ink/85">
          {ZAKAT_AYAH.urdu}
        </p>
      </blockquote>
      <figcaption className="mt-5 text-sm text-warmgrey">
        <span lang="en" dir="ltr" className="block font-medium text-gold-deep">
          {ZAKAT_AYAH.reference}
        </span>
        <span lang="ur" dir="rtl" className="mt-1 block leading-loose">
          {ZAKAT_AYAH.referenceUrdu} · ترجمہ: {ZAKAT_AYAH.translator}
        </span>
      </figcaption>
    </figure>
  );
}
