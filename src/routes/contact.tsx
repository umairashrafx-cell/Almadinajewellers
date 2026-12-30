import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronRight } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { ActionButton, ActionLink } from "@/components/ui/ActionButton";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import {
  CONTACT_SUBJECTS,
  contactEnquirySchema,
  submitContactEnquiry,
  type ContactEnquiry,
} from "@/lib/enquiries";
import { SITE, STORES, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { label, pageCopy, problem } from "@/lib/strings/page-copy";
import { useT } from "@/lib/strings/site";

export const Route = createFileRoute("/contact")({
  head: () => {
    const title = `Contact Us — ${SITE.name}`;
    const description = `Call ${SITE.phones[0]}, message us on WhatsApp at ${SITE.whatsappDisplay}, or send an enquiry. Sarafa Market, Mandi Bahauddin. Open Saturday to Thursday, 11:00am to 8:00pm; closed Friday.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}/contact` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}/contact` }],
    };
  },
  component: ContactPage,
});

const FAQS = [
  {
    q: "How do I order if I am not in Mandi Bahauddin?",
    a: "Message us on WhatsApp with the piece you want. We send photographs and a video, confirm the weight and the price against the day's gold rate, and deliver insured anywhere in Pakistan at no charge.",
  },
  {
    q: "How long does a bridal set take?",
    a: "Within ten days. Bridal work is made to order. We send photographs through the making so nothing is a surprise at the end. If your wedding is sooner than that, tell us the date and we will be honest about what is possible.",
  },
  {
    q: "How is the price calculated?",
    a: "Gold value plus making charges plus the value of any stones. The gold value is the net metal weight multiplied by the day's rate for that karat. Every product page shows the three parts separately, and the final price is confirmed at the counter on the day you buy.",
  },
  {
    q: "Can I exchange or sell a piece back?",
    a: "Yes. Bring the piece and its bill and we buy it back against the gold rate on the day you return, not the day you bought it. Making charges are not returned, which is standard across the trade.",
  },
  {
    q: "Do you take card or online payment?",
    a: "Payment is arranged in store, or in full before the piece is posted. Nothing is paid on this website — you enquire or send an order, we agree the price and the weight, and then payment is settled directly.",
  },
  {
    q: "Can rings be resized?",
    a: "Yes, and sizing is adjusted in store at no charge. For a ring bought as a gift, come in with the recipient afterwards and we will fit it properly.",
  },
];

function ContactPage() {
  const store = STORES[0]!;
  const t = useT();
  const faqs = t.lang === "ur" ? pageCopy("ur").contactFaqs : FAQS;

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <main>
        <section className="band-y bg-primary px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-widest text-champagne/70">
                <li>
                  <Link to="/" className="transition-colors hover:text-gold">
                    {t("crumb.home")}
                  </Link>
                </li>
                <ChevronRight
                  className="h-3 w-3 rtl:-scale-x-100"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <li aria-current="page" className="text-gold">
                  {t("contact.crumb")}
                </li>
              </ol>
            </nav>
            <h1 className="mt-6 font-display text-4xl font-light tracking-wide text-ivory sm:text-5xl">
              {t("contact.title")}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-champagne/80">
              {t("contact.lead")}
            </p>
          </div>
        </section>

        {/* Direct channels */}
        <section className="section-y mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-3">
            <Reveal>
              <div className="border-t border-gold/40 pt-6">
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
                  {t("contact.whatsapp")}
                </h2>
                <a
                  href={whatsappLink(t("contact.waQuestion"))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nums mt-3 block font-display text-2xl font-light text-primary transition-colors hover:text-gold"
                >
                  <bdi>{SITE.whatsappDisplay}</bdi>
                </a>
                <p className="mt-2 text-xs text-warmgrey">{t("contact.sameDay")}</p>
              </div>
            </Reveal>

            <Reveal delay={80}>
              <div className="border-t border-gold/40 pt-6">
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
                  {t("contact.phone")}
                </h2>
                <ul className="mt-3 space-y-1">
                  {store.phones.map((phone) => (
                    <li key={phone}>
                      <a
                        href={`tel:${phone.replace(/\s/g, "")}`}
                        className="nums font-display text-2xl font-light text-primary transition-colors hover:text-gold"
                      >
                        <bdi>{phone}</bdi>
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-warmgrey">
                  {t.lang === "ur" ? t("shop.hours") : store.hours} ·{" "}
                  {t.lang === "ur" ? t("footer.closed") : store.closed}
                </p>
              </div>
            </Reveal>

            <Reveal delay={160}>
              <div className="border-t border-gold/40 pt-6">
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
                  {t("contact.visit")}
                </h2>
                <address className="mt-3 not-italic leading-relaxed text-ink">
                  {t.lang === "ur" ? t("shop.address") : store.address}
                </address>
                <Link
                  to="/stores"
                  className="mt-3 inline-block border-b border-gold pb-0.5 text-[11px] font-semibold uppercase tracking-widest text-ink transition-colors hover:text-gold"
                >
                  {t("contact.map")}
                </Link>
              </div>
            </Reveal>
          </div>
        </section>

        <ContactForm />

        {/* FAQ */}
        <section id="faq" className="section-y scroll-mt-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow={t("contact.questions")}
              title={t("contact.faq")}
              description={t("contact.faqLead")}
            />

            <Accordion type="single" collapsible className="mt-12 border-t border-gold/30">
              {faqs.map((faq, i) => (
                <AccordionItem key={FAQS[i]?.q ?? faq.q} value={FAQS[i]?.q ?? faq.q}>
                  <AccordionTrigger className="text-start">{faq.q}</AccordionTrigger>
                  <AccordionContent>{faq.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>

            <FaqSchema />
          </div>
        </section>
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

function ContactForm() {
  const [sent, setSent] = useState<ContactEnquiry | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const t = useT();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactEnquiry>({
    resolver: zodResolver(contactEnquirySchema),
  });

  const err = (message: string | undefined) => (message ? problem(message, t.lang) : message);

  const onSubmit = async (values: ContactEnquiry) => {
    setFailure(null);
    try {
      await submitContactEnquiry(values);
      setSent(values);
    } catch (error) {
      setFailure(problem((error as Error).message, t.lang));
    }
  };

  if (sent) {
    return (
      <section className="section-y bg-champagne/25">
        <div className="mx-auto max-w-2xl px-4 text-center sm:px-6 lg:px-8">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gold">
            <Check className="h-6 w-6 text-primary" strokeWidth={2} />
          </span>
          <h2 className="mt-8 font-display text-3xl font-light tracking-wide text-primary sm:text-4xl">
            {t("contact.received")}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-warmgrey">
            {t.rich("contact.thanks", {
              name: sent.name.trim().split(" ")[0],
              phone: (
                <span className="nums" dir="ltr">
                  {sent.phone.trim()}
                </span>
              ),
            })}
          </p>
          <ActionLink
            className="mt-8"
            variant="outline"
            href={whatsappLink(
              `${t("contact.waSent")}\n${t("contact.waName", { name: sent.name.trim() })}${sent.subject ? `\n${t("contact.waAbout", { subject: label(sent.subject, t.lang) })}` : ""}`,
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("contact.continueWa")}
          </ActionLink>
        </div>
      </section>
    );
  }

  return (
    <section className="section-y bg-champagne/25">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t("contact.sendEyebrow")}
          title={t("contact.help")}
          description={t("contact.helpLead")}
        />

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-12 space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field label={t("contact.name")} error={err(errors.name?.message)} required>
              <input
                {...register("name")}
                type="text"
                autoComplete="name"
                aria-invalid={Boolean(errors.name)}
                className={inputClass}
              />
            </Field>

            <Field label={t("contact.phone")} error={err(errors.phone?.message)} required>
              <input
                {...register("phone")}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0321 1234567"
                aria-invalid={Boolean(errors.phone)}
                className={cn(inputClass, "nums")}
              />
            </Field>

            <Field label={t("contact.email")} error={err(errors.email?.message)}>
              <input
                {...register("email")}
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                className={inputClass}
              />
            </Field>

            <Field label={t("contact.subject")} error={err(errors.subject?.message)}>
              <select {...register("subject")} className={inputClass} defaultValue="">
                <option value="">{t("contact.general")}</option>
                {CONTACT_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {label(s, t.lang)}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label={t("contact.message")} error={err(errors.message?.message)} required>
            <textarea
              {...register("message")}
              rows={5}
              aria-invalid={Boolean(errors.message)}
              placeholder={t("contact.messagePlaceholder")}
              className={cn(inputClass, "resize-y")}
            />
          </Field>

          {failure && (
            <p role="alert" className="border border-rose/60 bg-rose/10 px-4 py-3 text-sm text-ink">
              {failure}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <ActionButton type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("contact.sending") : t("contact.send")}
            </ActionButton>
            <a
              href={whatsappLink(t("contact.waQuestion"))}
              target="_blank"
              rel="noopener noreferrer"
              className="border-b border-gold pb-0.5 text-[11px] font-semibold uppercase tracking-widest text-ink transition-colors hover:text-gold"
            >
              {t("contact.orWa")}
            </a>
          </div>

          <p className="text-xs leading-relaxed text-warmgrey">{t("contact.privacy")}</p>
        </form>
      </div>
    </section>
  );
}

const inputClass =
  "mt-2 w-full border border-gold/50 bg-ivory px-3 py-2.5 text-sm text-ink placeholder:text-warmgrey/60 focus-visible:border-gold focus-visible:outline-none";

function Field({
  label,
  error,
  required,
  children,
}: {
  label: string;
  error?: string | undefined;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
        {label}
        {required && <span className="ms-1 text-gold-deep">*</span>}
      </span>
      {children}
      {error && (
        <span role="alert" className="mt-2 block text-xs text-rose">
          {error}
        </span>
      )}
    </label>
  );
}

/** FAQPage schema — these answers can surface directly in search results. */
function FaqSchema() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
