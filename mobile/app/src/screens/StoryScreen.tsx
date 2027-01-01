import { ArrowRight, ChevronRight } from "lucide-react";

import founderPortrait from "@/assets/founder.webp";
import workshopImage from "@/assets/story-workshop.webp";
import banglesImage from "@/assets/cat-bangles.webp";
import { SITE } from "@/lib/site";

import { AppButton } from "../components/AppButton";
import { pageCopy } from "@/lib/strings/page-copy";

import { useT } from "../lib/strings";

/**
 * Who the shop is, in the app.
 *
 * The website's version of this page is a long scroll with a full-bleed hero
 * and two photographs; this is the same two generations and the same four
 * standards, at a length somebody will actually finish on a phone. Every
 * sentence is the website's own, from page-copy.
 *
 * The standards are the part that earns its place. "Two generations" is a
 * claim anybody can make; "weighed in front of you, hallmarked, priced in
 * three parts, bought back for life" is four things a customer can hold the
 * shop to, and they are the reason this screen exists rather than being a
 * paragraph on the home screen.
 */
export function StoryScreen({
  showStore,
  showFounder,
}: {
  showStore: () => void;
  showFounder: () => void;
}) {
  return (
    <div className="pb-10">
      <Hero />

      <div className="px-4">
        <Founder onOpen={showFounder} />
        <Generations />
        <Workshop />
        <Standards />
        <Visit onStore={showStore} />
      </div>
    </div>
  );
}

function Hero() {
  const t = useT();
  return (
    <section className="relative overflow-hidden bg-primary">
      <img
        src={workshopImage}
        alt={t("story.heroAlt")}
        /*
          Biased up from centre, as on the website and for the same reason: a
          centred crop of a landscape frame cuts the goldsmith's cap off and
          spends the room on the bench instead of on him.
        */
        className="absolute inset-0 h-full w-full object-cover object-[50%_22%] opacity-80"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-primary via-primary/75 to-primary/10"
      />

      <div className="relative px-4 pt-24 pb-6">
        <p className="text-[10px] font-semibold tracking-[0.3em] text-gold uppercase">
          {t("story.since", { year: SITE.founded })}
        </p>
        <h1 className="font-display mt-3 text-3xl leading-tight text-ivory">
          {t("story.heroTop")}
          <br />
          {t("story.heroBottom")}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ivory/75">
          {t("story.heroBody", { founder: SITE.founder })}
        </p>
      </div>
    </section>
  );
}

/** The way to the founder's own page. */
function Founder({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="tap-flat card-lift mt-6 flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-primary px-4 pt-3 text-start"
    >
      <img
        src={founderPortrait}
        alt=""
        width={1160}
        height={1356}
        className="w-24 shrink-0 [mask-image:linear-gradient(to_right,transparent_7%,black_26%,black_74%,transparent_93%)]"
      />
      <span className="min-w-0 flex-1 pb-3">
        <span className="font-display block text-xl leading-tight text-ivory">
          {t("founder.name")}
        </span>
        <span className="mt-1 block text-[13px] text-champagne/85">{t("founder.role")}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-gold rtl:-scale-x-100" aria-hidden />
    </button>
  );
}

/** The two generations and today, on a rule, in order. */
function Generations() {
  const t = useT();
  const { generations } = pageCopy(t.lang);
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg text-primary">{t("story.built")}</h2>

      <ol className="mt-5 space-y-7 border-s border-gold/40 ps-6">
        {generations.map((generation) => (
          <li key={generation.era} className="relative">
            <span
              aria-hidden
              className="absolute top-1.5 -start-[27px] h-2.5 w-2.5 rounded-full bg-gold"
            />
            <p className="text-[10px] font-semibold tracking-[0.25em] text-gold-deep uppercase">
              {generation.era}
            </p>
            <h3 className="font-display mt-1.5 text-lg leading-snug text-primary">
              {generation.title}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-warmgrey">{generation.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Workshop() {
  const t = useT();
  return (
    <section className="mt-9">
      <img
        src={banglesImage}
        alt={t("story.benchAlt")}
        loading="lazy"
        className="card-lift aspect-[5/3] w-full rounded-2xl object-cover"
      />

      <p className="mt-5 text-[10px] font-semibold tracking-[0.25em] text-gold-deep uppercase">
        {t("story.workshop")}
      </p>
      <h2 className="font-display mt-2 text-xl leading-snug text-primary">
        {t("story.workshopTitle")}
      </h2>

      <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-warmgrey">
        <p>{t("story.workshop1")}</p>
        <p>{t("story.workshop2")}</p>
        <p>{t("story.workshop3")}</p>
      </div>
    </section>
  );
}

/** The four promises, each on its own card. */
function Standards() {
  const t = useT();
  const { standards } = pageCopy(t.lang);
  return (
    <section className="mt-9">
      <h2 className="font-display text-lg text-primary">{t("story.standards")}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-warmgrey">{t("story.standardsBody")}</p>

      <ul className="mt-4 space-y-2.5">
        {standards.map((standard) => (
          <li
            key={standard.title}
            className="card-lift-sm rounded-xl border border-gold/15 bg-white px-4 py-3.5"
          >
            <h3 className="text-[13px] font-semibold text-ink">{standard.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-warmgrey">{standard.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Visit({ onStore }: { onStore: () => void }) {
  const t = useT();
  return (
    <section className="card-lift mt-9 rounded-2xl bg-primary px-5 py-6">
      <h2 className="font-display text-xl text-ivory">{t("story.visit")}</h2>
      <p className="mt-2.5 text-[13px] leading-relaxed text-ivory/75">{t("story.visitBody")}</p>

      <AppButton variant="gold" onClick={onStore} className="mt-5">
        {t("story.find")}
        <ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
      </AppButton>
    </section>
  );
}
