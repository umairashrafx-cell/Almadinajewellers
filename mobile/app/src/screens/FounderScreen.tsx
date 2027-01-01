import { Phone } from "lucide-react";

import founderPortrait from "@/assets/founder.webp";
import { SITE } from "@/lib/site";
import { pageCopy } from "@/lib/strings/page-copy";

import { AppLink } from "../components/AppButton";
import { VisitingCards } from "../components/VisitingCards";
import { useT } from "../lib/strings";

/**
 * The founder's own page, opened from Our Story as it is on the website.
 *
 * The facts are the website's (FOUNDER_* in page-copy), and they are only what
 * the shop has said about him. His sons are here as their visiting cards,
 * which is where the website's links on their names lead.
 */
export function FounderScreen() {
  return (
    <div className="pb-10">
      <Hero />

      <div className="px-4">
        <Offices />
        <Life />
        <Rules />
      </div>
    </div>
  );
}

function Hero() {
  const t = useT();
  return (
    <section className="overflow-hidden bg-primary px-4 pt-8">
      <h1 className="font-display text-3xl leading-tight text-ivory">{t("founder.name")}</h1>
      <p className="mt-3 text-sm leading-relaxed text-champagne/85">
        {t("founder.lead", { year: SITE.founded })}
      </p>
      <AppLink
        variant="gold"
        href={`tel:${SITE.founderPhone.replace(/\s/g, "")}`}
        aria-label={t("card.callName", { name: t("founder.name") })}
        className="mt-5"
      >
        <Phone className="h-4 w-4" aria-hidden />
        <span className="nums" dir="ltr">
          {SITE.founderPhone}
        </span>
      </AppLink>

      {/*
        A cut-out, so he stands on the green. The brass plate covers the cut at
        the foot, and the picture's straight sides fade into the green.
      */}
      <img
        src={founderPortrait}
        alt={t("founder.name")}
        width={1160}
        height={1356}
        className="mx-auto mt-6 w-64 max-w-full [mask-image:linear-gradient(to_right,transparent_7%,black_26%,black_74%,transparent_93%)]"
      />
    </section>
  );
}

/** The offices he holds, on a brass plate like the one on an office door. */
function Offices() {
  const t = useT();
  const { founderOffices } = pageCopy(t.lang);
  return (
    <section
      aria-label={t("founder.offices")}
      className="card-lift relative -mt-8 rounded-2xl bg-[linear-gradient(105deg,var(--gold)_0%,var(--gold-light)_28%,var(--gold)_52%,var(--gold-light)_78%,var(--gold)_100%)] p-1.5"
    >
      <ul className="divide-y divide-primary/25 rounded-xl border border-primary/30 px-4">
        {founderOffices.map((office) => (
          <li key={office.title} className="py-3.5 text-primary-deep">
            <p className="font-display text-lg leading-tight font-medium">{office.title}</p>
            <p className="mt-1 text-[13px] leading-snug font-medium">{office.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 1980, 1995 and today, and the two who are at the counter today. */
function Life() {
  const t = useT();
  const { founderLife } = pageCopy(t.lang);
  return (
    <section className="mt-9">
      <h2 className="font-display text-lg text-primary">{t("founder.life")}</h2>

      <ol className="mt-5 space-y-7 border-s border-gold/40 ps-6">
        {founderLife.map((step) => (
          <li key={step.era} className="relative">
            <span
              aria-hidden
              className="absolute top-1.5 -start-[29.5px] h-2.5 w-2.5 rounded-full bg-gold"
            />
            <p className="text-[13px] font-semibold text-gold-deep">{step.era}</p>
            <h3 className="font-display mt-1 text-lg leading-snug text-primary">{step.title}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-warmgrey">{step.body}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6">
        <VisitingCards />
      </div>
    </section>
  );
}

function Rules() {
  const t = useT();
  const { founderRules } = pageCopy(t.lang);
  return (
    <section className="mt-10">
      <figure className="rounded-2xl bg-champagne/40 px-6 py-8 text-center">
        <blockquote className="font-display text-2xl leading-snug text-primary">
          {t("founder.quote")}
        </blockquote>
        <figcaption className="mt-3 text-[13px] text-warmgrey">{t("founder.quoteBy")}</figcaption>
      </figure>

      <h2 className="font-display mt-9 text-lg text-primary">{t("founder.rules")}</h2>
      <ul className="mt-4 space-y-2.5">
        {founderRules.map((rule) => (
          <li
            key={rule.title}
            className="card-lift-sm rounded-xl border border-gold/15 bg-white px-4 py-3.5"
          >
            <h3 className="text-[13px] font-semibold text-ink">{rule.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-warmgrey">{rule.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
