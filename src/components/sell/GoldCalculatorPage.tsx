import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { PageHero } from "@/components/page/PageHero";
import { GoldValueCalculator, type Mode } from "@/components/sell/GoldValueCalculator";

import { formatRateStamp, type RateSnapshot } from "@/lib/rates";
import { useT } from "@/lib/strings/site";

const PAGES = {
  gold: { title: "nav.goldCalculator", lead: "goldCalcPage.lead", path: "/gold-calculator" },
  cash: { title: "nav.cashToGold", lead: "cashToGoldPage.lead", path: "/cash-to-gold" },
} as const;

/** The gold rate page's calculator on a page of its own, one way round each. */
export function GoldCalculatorPage({ snapshot, mode }: { snapshot: RateSnapshot; mode: Mode }) {
  const t = useT();
  const { title, lead, path } = PAGES[mode];

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <main>
        <PageHero
          title={t(title)}
          intro={t(lead)}
          home={t("crumb.home")}
          trail={[{ name: t(title), path }]}
        >
          {snapshot.date ? (
            <p className="nums flex items-center gap-2.5 text-[15px] font-medium text-ink">
              <span className="live-dot text-gold-deep" aria-hidden="true" />
              {t("home.updated", { stamp: formatRateStamp(snapshot, t.lang) })}
            </p>
          ) : null}
        </PageHero>

        {/* No space above: the calculator brings its own. */}
        <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 lg:pb-24">
          <GoldValueCalculator snapshot={snapshot} side="buy" only={mode} />
        </div>
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
