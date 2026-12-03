import heroImage1280 from "@/assets/hero-bangles-1280.webp";
import heroImage1920 from "@/assets/hero-bangles-1920.webp";
import heroImage2560 from "@/assets/hero-bangles-2560.webp";
import heroMotionPoster from "@/assets/video/hero-motion-poster.webp";
import { HeroMotion } from "@/components/home/HeroMotion";
import { ActionLink } from "@/components/ui/ActionButton";
import { SITE } from "@/lib/site";

/**
 * Full-screen hero: the house film where it fits, the still photograph where it
 * does not, under a green gradient that keeps the headline legible over both.
 */
export function Hero() {
  return (
    <section className="relative -mt-[var(--header-h)] flex min-h-screen items-end overflow-hidden">
      {/*
        The still. On a portrait screen the film covers it, so the picture
        served there is the film's own first frame — the same file as its
        poster, fetched once — rather than a 2560px photograph nobody sees.
        Decorative: the headline says what the page is.

        It is the largest thing on screen when the page opens, so it is fetched
        at high priority, and a landscape screen is sent the width it needs —
        1280, 1920 or 2560 pixels — rather than the full photograph every time.
      */}
      <picture>
        <source media="(orientation: portrait)" srcSet={heroMotionPoster} />
        <img
          src={heroImage1920}
          srcSet={`${heroImage1280} 1280w, ${heroImage1920} 1920w, ${heroImage2560} 2560w`}
          sizes="100vw"
          alt=""
          width={2560}
          height={1707}
          fetchPriority="high"
          className="ken-burns absolute inset-0 h-full w-full object-cover"
        />
      </picture>
      <HeroMotion />
      <div
        className="absolute inset-0 z-[1]"
        style={{
          background:
            "linear-gradient(to top, var(--primary-deep) 0%, oklch(0.16 0.035 160 / 0.75) 35%, oklch(0.16 0.035 160 / 0.25) 100%)",
        }}
      />

      <div className="relative z-20 mx-auto w-full max-w-7xl px-4 pb-24 pt-40 sm:px-6 lg:px-8 lg:pb-32">
        {/*
          The same ornament the sections below open with, so the front door and
          the rest of the house are speaking one language. Decoration: the
          place name beside it is the content.
        */}
        <p className="flex items-center gap-4 text-[11px] uppercase tracking-[0.35em] text-gold">
          <span className="block h-[5px] w-[5px] shrink-0 rotate-45 bg-gold" aria-hidden="true" />
          Sarafa Market · Mandi Bahauddin
        </p>
        <h1 className="mt-6 max-w-3xl font-display text-[clamp(2.75rem,1.9rem+3.6vw,5rem)] font-light leading-[1.02] tracking-wide text-ivory [text-shadow:0_2px_24px_oklch(0.16_0.035_160/0.55)]">
          {SITE.tagline}
        </h1>
        <p className="mt-7 max-w-xl text-[15px] leading-relaxed text-champagne/90 sm:text-base">
          The rate is posted daily. The weight is shown openly. The making charge is told upfront.
        </p>
        {/*
          The two actions are given different weight on purpose. They used to
          be the same size side by side, so the page asked a first-time visitor
          to choose between browsing and booking a bridal appointment as though
          those were the same size of decision.
        */}
        <div className="mt-10 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
          <ActionLink href="#categories" className="px-9 py-4 text-[13px]">
            Explore Collections
          </ActionLink>
          <ActionLink variant="ghostLight" href="/bridal#consultation">
            Book a Bridal Consultation
          </ActionLink>
        </div>
      </div>
    </section>
  );
}
