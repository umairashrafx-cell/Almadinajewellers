import storyImage from "@/assets/story-workshop.webp";
import { Reveal } from "@/components/ui/Reveal";
import { TextLink } from "@/components/ui/TextLink";
import { SITE } from "@/lib/site";
import { useT } from "@/lib/strings/site";

/** The workshop, and the house story beside it. */
export function StorySplit() {
  const t = useT();
  return (
    <section className="section-y bg-ivory">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-8">
        <Reveal className="lg:col-span-6">
          <img
            src={storyImage}
            alt={t("home.storyAlt")}
            loading="lazy"
            width={1200}
            height={1400}
            className="aspect-[4/3] w-full rounded-xl object-cover lg:aspect-[5/6]"
          />
        </Reveal>

        <Reveal className="lg:col-span-6 lg:pe-10">
          <h2 className="type-heading text-primary">{t("home.storyTitle")}</h2>
          <p className="mt-5 text-base leading-relaxed text-ink/80">
            {t("home.story1", { founder: t.lang === "ur" ? t("home.founder") : SITE.founder })}
          </p>
          <p className="mt-4 text-base leading-relaxed text-ink/80">{t("home.story2")}</p>
          <TextLink to="/our-story" className="mt-5">
            {t("home.storyEyebrow")}
          </TextLink>
        </Reveal>
      </div>
    </section>
  );
}
