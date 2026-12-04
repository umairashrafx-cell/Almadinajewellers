import { Link } from "@tanstack/react-router";
import storyImage from "@/assets/story-workshop.webp";
import { Reveal } from "@/components/ui/Reveal";
import { SITE } from "@/lib/site";
import { useT } from "@/lib/strings/site";

/** Editorial split: image left, house story right. */
export function StorySplit() {
  const t = useT();
  return (
    <section className="section-y bg-ivory">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:px-8">
        <Reveal>
          <img
            src={storyImage}
            alt={t("home.storyAlt")}
            loading="lazy"
            width={1200}
            height={1400}
            className="aspect-[4/5] w-full object-cover"
          />
        </Reveal>

        <Reveal delay={80}>
          <p className="text-[11px] uppercase tracking-[0.3em] text-gold-deep">
            {t("home.storyEyebrow")}
          </p>
          <h2 className="mt-4 font-display text-4xl font-light tracking-wide text-primary lg:text-5xl">
            {t("home.storyTitle")}
          </h2>
          <p className="mt-6 text-sm leading-relaxed text-warmgrey">
            {t("home.story1", { founder: t.lang === "ur" ? t("home.founder") : SITE.founder })}
          </p>
          <p className="mt-4 text-sm leading-relaxed text-warmgrey">{t("home.story2")}</p>
          <Link
            to="/our-story"
            className="mt-8 inline-flex min-h-11 items-center text-[12px] font-semibold uppercase tracking-widest text-primary transition-colors hover:text-gold"
          >
            <span className="border-b border-gold pb-1">{t("home.storyEyebrow")}</span>
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
